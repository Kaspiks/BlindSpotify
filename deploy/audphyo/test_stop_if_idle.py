"""Offline checks of what keeps the audphyo relay's GPU time down. No Colab session required."""
import json
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from subprocess import CompletedProcess, TimeoutExpired
from types import SimpleNamespace
from unittest.mock import Mock
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.append(str(Path(__file__).resolve().parents[3] / "audphyo/research/stems/relay"))
import relay


class ShutdownTests(unittest.TestCase):
    def setUp(self):
        # Avoid starting the real worker, CLI and idle monitor.
        self.service = relay.Relay.__new__(relay.Relay)
        self.service.cfg = SimpleNamespace(session="test-session", token="test-token")
        self.service.jobs_lock = threading.Lock()
        self.service.jobs = {}
        self.rt = self.service.runtime = relay.Runtime(self.service.cfg)
        self.rt.state = "ready"
        self.rt.colab = Mock(return_value=CompletedProcess([], 0, stdout="", stderr=""))

    def test_requires_authentication_and_is_idempotent(self):
        handler = type("TestHandler", (relay.Handler,), {"relay": self.service})
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                url = f"http://127.0.0.1:{server.server_port}/runtime/stop-if-idle"
                with self.assertRaises(HTTPError) as error:
                    urlopen(Request(url, method="POST"), timeout=2)
                self.assertEqual(error.exception.code, 401)
                error.exception.close()
                self.rt.colab.assert_not_called()
                for _ in range(2):
                    request = Request(url, method="POST", headers={"Authorization": "Bearer test-token"})
                    with urlopen(request, timeout=2) as res:
                        self.assertEqual(json.load(res), {"runtime": "stopped"})
                self.rt.colab.assert_called_once_with("stop", "-s", "test-session", timeout=300)
            finally:
                server.shutdown()

    def test_protects_other_jobs_and_uncollected_results(self):
        for state in ("queued", "forwarding", "forwarded"):
            self.service.jobs["other"] = {"status": state}
            self.assertEqual(self.service.stop_if_idle(), "busy")
        self.service.jobs["other"]["result"] = {"status": "done"}
        self.assertEqual(self.service.stop_if_idle(), "busy")
        self.rt.colab.assert_not_called()
        self.service.jobs["other"]["result"] = {"status": "error"}
        self.assertEqual(self.service.stop_if_idle(), "stopped")

    def test_preserves_runtime_start_and_allows_retry_after_timeout(self):
        with self.rt.lock:
            self.assertEqual(self.service.stop_if_idle(), "busy")
        self.rt.colab.assert_not_called()
        self.rt.colab.side_effect = TimeoutExpired("stop", 300)
        self.assertEqual(self.service.stop_if_idle(), "failed")
        self.rt.colab.side_effect = None
        self.assertEqual(self.service.stop_if_idle(), "stopped")

    def test_songs_saved_to_drive_do_not_hold_the_gpu(self):
        saved = {"status": "done", "stems": ["kick", "bass"], "drive_files": {"kick": "a", "bass": "b"}}
        self.service.jobs["mine"] = {"status": "forwarded", "result": saved}
        self.assertEqual(self.service.stop_if_idle(), "stopped")
        self.rt.state = "ready"
        self.service.jobs["partly"] = {"status": "forwarded", "result": {**saved, "drive_files": {"kick": "a"}}}
        self.assertEqual(self.service.stop_if_idle(), "busy")


class SameSongTests(unittest.TestCase):
    def setUp(self):
        self.data = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.service = relay.Relay.__new__(relay.Relay)
        self.service.jobs, self.service.jobs_lock, self.service.work = {}, threading.Lock(), Mock()
        self.service.runtime, self.service.last_activity = Mock(), 0
        self.service.drive = Mock()
        self.service.drive.call.return_value = {"trashed": False}
        self.service.done_songs = relay.DoneSongs(self.data / "done.json")

    def upload(self, digest):
        path = self.data / "song.flac"
        path.write_bytes(b"fLaC")
        return self.service.submit(path, "Song", digest)

    def separate(self, job):
        result = {"status": "done", "stems": ["kick"], "drive_files": {"kick": "id"}, "job": "x"}
        self.service.jobs[job].update(status="forwarded", backend="b" * 32)
        self.service.runtime.request.return_value = Mock(__enter__=lambda s: Mock(read=lambda *a: json.dumps(result).encode()),
                                                         __exit__=lambda *a: None)
        return self.service.poll_runtime(self.service.jobs[job])

    def test_the_same_audio_is_separated_once(self):
        first = self.upload("aa")
        self.assertEqual(self.upload("aa"), first)              # sent again while it is queued
        self.assertNotEqual(self.upload("bb"), first)
        self.separate(first)
        self.service.done_songs = relay.DoneSongs(self.data / "done.json")   # as after a restart
        self.service.jobs.clear()
        self.service.work.put.reset_mock()
        again = self.upload("aa")
        self.service.work.put.assert_not_called()
        self.assertEqual(self.service.status(again)[1]["drive_files"], {"kick": "id"})
        self.assertFalse((self.data / "song.flac").exists())

    def test_drive_timeout_does_not_spend_gpu_time(self):
        self.separate(self.upload("aa"))
        self.service.jobs.clear()
        self.service.work.put.reset_mock()
        self.service.drive.call.side_effect = TimeoutError("Drive unavailable")
        with self.assertRaises(relay.CacheUnavailable):
            self.upload("aa")
        self.service.work.put.assert_not_called()
        self.assertFalse((self.data / "song.flac").exists())
        self.assertIsNotNone(self.service.done_songs.get("aa"))
        self.service.drive.call.side_effect = None
        self.upload("aa")
        self.service.work.put.assert_not_called()

    def test_separates_again_when_drive_no_longer_has_the_stems(self):
        self.separate(self.upload("aa"))
        self.service.jobs.clear()
        self.service.work.put.reset_mock()
        self.service.drive.call.return_value = {"trashed": True}
        self.upload("aa")
        self.service.work.put.assert_called_once()
        self.assertIsNone(self.service.done_songs.get("aa"))

    def test_a_shared_job_stays_until_the_last_client_is_done(self):
        job = self.upload("aa")
        self.upload("aa")
        handler = relay.Handler.__new__(relay.Handler)
        handler.relay, handler.path = self.service, f"/jobs/{job}"
        handler.authorised, handler.reply = lambda: True, Mock()
        self.service.playlists = Mock(delete=Mock(return_value=False))
        handler.do_DELETE()
        self.assertIn(job, self.service.jobs)
        handler.do_DELETE()
        self.assertNotIn(job, self.service.jobs)


if __name__ == "__main__":
    unittest.main()
