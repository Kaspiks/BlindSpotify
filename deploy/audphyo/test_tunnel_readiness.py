"""Exercise the actual Colab bootstrap with simulated processes, DNS and time."""
from pathlib import Path
import contextlib
import io
import subprocess
import time
import unittest
from unittest.mock import patch, mock_open, Mock
import urllib.request

SCRIPT = Path(__file__).resolve().parents[3] / "audphyo/research/stems/relay/colab_setup.py"


class StartupTests(unittest.TestCase):
    def simulate(self, available):
        now = [0]
        self.enterContext(patch.object(time, "sleep", side_effect=lambda n: now.__setitem__(0, now[0]+n)))
        self.enterContext(patch.object(time, "monotonic", side_effect=lambda: now[0]))
        self.enterContext(patch.object(subprocess, "run", return_value=Mock(stdout="CUDA True")))
        self.enterContext(patch("os.path.exists", return_value=True))
        self.enterContext(patch("builtins.open", mock_open(read_data="https://test.trycloudflare.com")))
        procs = []

        def start(*args, **kwargs):
            proc = Mock()
            proc.poll.return_value = None
            procs.append(proc)
            return proc

        def request(url, **kwargs):
            if "localhost" not in url and len(procs) < available:
                raise OSError("no DNS record")
            return io.BytesIO(b'{"model":"test","device":"cuda"}')

        self.enterContext(patch.object(subprocess, "Popen", side_effect=start))
        self.enterContext(patch.object(urllib.request, "urlopen", side_effect=request))
        code = SCRIPT.read_text().replace("__ARGS__", "[]")
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            try:
                exec(compile(code, str(SCRIPT), "exec"), {})
            except SystemExit as e:
                self.assertIn("no healthy tunnel", str(e))
        return output.getvalue(), procs, now[0]

    def test_bad_address_is_renewed_with_the_same_gpu(self):
        log, procs, elapsed = self.simulate(3)
        self.assertEqual(len(procs), 3)
        procs[0].terminate.assert_not_called()
        procs[1].terminate.assert_called_once()
        procs[2].terminate.assert_not_called()
        self.assertEqual(log.count("AUDPHYO_BACKEND_URL="), 1)

    def test_never_advertises_dead_tunnels(self):
        log, procs, elapsed = self.simulate(100)
        self.assertNotIn("AUDPHYO_BACKEND_URL=", log)
        self.assertLess(elapsed, 250)
        for tunnel in procs[1:]:
            tunnel.terminate.assert_called_once()


if __name__ == "__main__":
    unittest.main()
