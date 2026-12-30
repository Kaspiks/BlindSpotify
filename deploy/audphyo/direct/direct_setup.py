"""Runs on Colab. Only the local kernel can reach the separation server."""
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import time
import urllib.request

ARGS = __ARGS__
print("installing audio-separator", flush=True)
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", "audio-separator[gpu]", "soundfile"], check=True)
import torch

if not torch.cuda.is_available():
    raise RuntimeError("no GPU on this runtime")

# Keep the server credential within this runtime. CLI requests read it locally.
root = Path("/content/audphyo")
root.mkdir(mode=0o700, exist_ok=True)
token = secrets.token_urlsafe(32)
(root / "token").write_text(token)
with (root / "worker.log").open("w") as log:
    worker = subprocess.Popen(
        [sys.executable, "-u", "/content/server.py", "--host", "127.0.0.1", "--port", "8765", *ARGS],
        env=dict(os.environ, AUDPHYO_TOKEN=token, TMPDIR=str(root)),
        stdout=log, stderr=subprocess.STDOUT, start_new_session=True,
    )

deadline = time.monotonic() + 480
while time.monotonic() < deadline and worker.poll() is None:
    try:
        req = urllib.request.Request("http://127.0.0.1:8765/health")
        with urllib.request.urlopen(req, timeout=3) as reply:
            info = json.load(reply)
        if info.get("device") == "cuda" and info.get("model") and worker.poll() is None:
            print("AUDPHYO_DIRECT_READY", flush=True)
            break
    except (OSError, ValueError):
        pass
    print("Loading separation models", flush=True)
    time.sleep(5)
else:
    raise RuntimeError("GPU separation server did not start")
