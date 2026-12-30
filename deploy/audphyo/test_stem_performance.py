"""Offline separation and Drive lifecycle tests. No network or GPU."""
import json
from pathlib import Path
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

STEMS = Path(__file__).resolve().parents[3] / "audphyo/research/stems"
sys.path.insert(0, str(STEMS))
import server


class Pipeline(unittest.TestCase):
    def setUp(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.backend = server.EchoBackend(0)
        self.enterContext(patch.multiple(server, ROOT=root, JOBS={},
                          STATE={"backend": self.backend, "drive": {"enabled": True}}))

    def submit(self, job):
        folder = server.ROOT / job
        folder.mkdir()
        (folder / "input").write_bytes(b"fLaC" + job.encode())
        event = threading.Event()
        server.set_job(job, status="queued", event=event, title=job)
        server.run_job(job)
        return event

    def test_overlap_preserves_results_until_both_saves_finish(self):
        saving = threading.Event()
        resume = threading.Event()

        def save(job, out, stems, title):
            if job == "first":
                saving.set()
                if not resume.wait(5):
                    raise RuntimeError("stalled")
            return {k: title + "-" + k for k in stems}

        with patch.object(server, "save_to_drive", side_effect=save):
            self.backend.warnings = ["first only"]
            one = self.submit("first")
            thread = threading.Thread(target=server.finish_upload, args=server.SAVES.get_nowait())
            thread.start()
            try:
                self.assertTrue(saving.wait(2))
                self.backend.warnings.clear()
                two = self.submit("second")
                self.assertFalse(one.is_set())
                self.assertFalse(two.is_set())
                self.assertEqual(server.JOBS["first"]["status"], "running")
                self.assertEqual((server.ROOT / "second/kick.flac").read_bytes(), b"fLaCsecond")
            finally:
                resume.set()
                thread.join(5)
                server.SAVES.task_done()
            server.finish_upload(*server.SAVES.get_nowait())
            server.SAVES.task_done()
        self.assertTrue(one.is_set() and two.is_set())
        self.assertEqual(server.JOBS["first"]["warnings"], ["first only"])
        self.assertEqual(server.JOBS["second"]["warnings"], [])
        self.assertEqual(server.JOBS["second"]["drive_files"]["kick"], "second-kick")

    def test_drive_failure_keeps_runtime_stems(self):
        event = self.submit("test")
        with patch.object(server, "save_to_drive", side_effect=TimeoutError("timeout")):
            server.finish_upload(*server.SAVES.get_nowait())
            server.SAVES.task_done()
        self.assertTrue(event.is_set())
        self.assertEqual(server.JOBS["test"]["status"], "done")
        self.assertNotIn("drive_files", server.JOBS["test"])
        self.assertIn("timeout", server.JOBS["test"]["warnings"][0])
        self.assertEqual((server.ROOT / "test/kick.flac").read_bytes(), b"fLaCtest")

    def test_deleted_job_is_not_recreated(self):
        self.submit("removed")
        del server.JOBS["removed"]
        with patch.object(server, "save_to_drive") as save:
            server.finish_upload(*server.SAVES.get_nowait())
            server.SAVES.task_done()
            save.assert_not_called()
        self.assertNotIn("removed", server.JOBS)

    def test_no_drive_finishes_immediately(self):
        server.STATE.pop("drive")
        self.assertTrue(self.submit("single").is_set())
        self.assertEqual(server.JOBS["single"]["status"], "done")
        self.assertTrue(server.SAVES.empty())

    def test_notebook_embeds_the_current_worker_and_best_settings(self):
        notebook = json.loads((STEMS / "colab_separation_server.ipynb").read_text())
        cells = ["".join(c["source"]) for c in notebook["cells"]]
        self.assertIn("%%writefile /content/server.py\n" + (STEMS / "server.py").read_text().rstrip("\n"), cells)
        self.assertTrue(any('QUALITY = "best"' in c for c in cells))


if __name__ == "__main__":
    unittest.main()
