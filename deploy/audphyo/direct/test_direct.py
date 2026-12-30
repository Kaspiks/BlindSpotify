"""Offline tests against the staged relay. The CLI stand-in executes the real kernel request helper."""
import contextlib
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch, Mock

import relay


class DirectTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.rt = relay.Runtime(SimpleNamespace(session="test", server_py="server.py", server_args=[],
                                                gpu="T4", gpu_fallback=[]))
        self.rt.state = "ready"
        self.rt.colab = self.cli
        self.calls = []
        self.requests = []
        self.ready = True
        self.uploaded = None
        self.metadata = {"job": "1"*32}
        self.script = ""
        (self.root / "token").write_text("private-worker-token")

    def cli(self, op, *args, **kwargs):
        self.calls.append(op)
        self.assertEqual(args[:2], ("-s", "test"))
        out = ""
        if op == "upload" and args[2] != "server.py":
            self.uploaded = (self.root / Path(args[3]).name)
            self.uploaded.write_bytes(Path(args[2]).read_bytes())
        if op == "download":
            Path(args[3]).write_bytes(b"fLaCfixture")
        if op == "exec":
            text = Path(args[3]).read_text()
            if "def kernel_request" in text:
                self.script = text
                buf = io.StringIO()
                with contextlib.redirect_stdout(buf), patch("urllib.request.urlopen", self.respond):
                    exec(text.replace("/content/audphyo", str(self.root)), {})
                out = buf.getvalue()
            elif relay.PROBE_REPLY in text:
                out = relay.PROBE_REPLY
            else:
                compile(text, "setup", "exec")
                self.assertNotIn("cloudflared", text)
                out = "AUDPHYO_DIRECT_READY" if self.ready else "installing audio-separator"
        return subprocess.CompletedProcess(args, 0, out, "")

    def respond(self, request, timeout):
        self.assertTrue(request.full_url.startswith("http://127.0.0.1:8765/"))
        self.assertEqual(request.headers["Authorization"], "Bearer private-worker-token")
        self.requests.append(request)
        stream = io.BytesIO(json.dumps(self.metadata).encode())
        stream.status = 200
        return stream

    def test_submit_poll_and_retrieve(self):
        p = self.root / "recording"
        p.write_bytes(b"fLaCinput")
        with self.rt.request("POST", "/separate?async=1", p, {"X-Audphyo-Title": "a'\\b"}) as response:
            self.assertEqual(json.load(response), self.metadata)
        self.assertFalse(self.uploaded.exists())
        self.assertEqual(self.requests[-1].data, p.read_bytes())
        self.metadata = {"status": "done", "stems": ["vocals"]}
        path = "/jobs/" + "1"*32
        self.assertEqual(json.load(self.rt.request("GET", path)), self.metadata)
        with self.rt.request("GET", path + "/vocals.flac") as stream:
            self.assertEqual(stream.read(), b"fLaCfixture")
        self.rt.request("DELETE", path).close()
        self.assertEqual(self.requests[-1].method, "DELETE")

    def test_drive_token_not_in_code(self):
        grant = b'{"token":"private-drive-credential"}'
        self.rt.request("POST", "/drive", grant).close()
        self.assertNotIn("private-drive-credential", self.script)
        self.assertEqual(self.requests[-1].data, grant)
        self.assertFalse(self.uploaded.exists())

    def test_malformed_name_or_stopped_session_never_downloads(self):
        with self.assertRaises(ValueError):
            self.rt.request("GET", "/jobs/" + "a"*32 + "/../escape.flac")
        self.rt.state = "stopped"
        with self.assertRaises(RuntimeError):
            self.rt.request("GET", "/jobs/" + "a"*32 + "/bass.flac")
        self.assertFalse(self.calls)

    def test_start_reuse_and_stop(self):
        self.rt.state = "stopped"
        self.rt.ensure_ready()
        self.rt.ensure_ready()
        self.assertEqual(self.calls.count("upload"), 1)
        self.rt.stop("finished")
        self.assertEqual(self.rt.state, "stopped")
        self.assertEqual(self.calls[-1], "stop")

    def test_failed_setup_stops_immediately(self):
        self.rt.state = "stopped"
        self.ready = False
        with self.assertRaisesRegex(RuntimeError, "setup"):
            self.rt.ensure_ready()
        self.assertEqual(self.calls[-1], "stop")
        self.assertEqual(self.rt.state, "stopped")


if __name__ == "__main__":
    unittest.main()
