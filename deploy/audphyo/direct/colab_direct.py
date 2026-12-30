"""Audphyo relay transport. Files use Colab's CLI, control messages use the runtime's loopback interface."""
import base64
import hashlib
import inspect
import io
import json
from pathlib import Path
import re
import tempfile
import threading
import urllib.error
import uuid


def kernel_request(method, path, headers, upload, digest):
    """This function runs in the Colab kernel. Only its response leaves the session."""
    import base64
    import hashlib
    import json
    from pathlib import Path
    import urllib.error
    import urllib.request

    root = Path("/content/audphyo")
    body = None
    if upload:
        file = Path(upload)
        try:
            body = file.read_bytes()
        finally:
            file.unlink(missing_ok=True)
        if hashlib.sha256(body).hexdigest() != digest:
            raise ValueError("incomplete upload")
    headers["Authorization"] = "Bearer " + (root / "token").read_text()
    req = urllib.request.Request("http://127.0.0.1:8765" + path, method=method, headers=headers, data=body)
    try:
        with urllib.request.urlopen(req, timeout=90) as response:
            result = [response.status, json.load(response)]
    except urllib.error.HTTPError as error:
        result = [error.code, {}]
    print("AUDPHYO_RESPONSE_" + base64.b64encode(json.dumps(result).encode()).decode() + "_END", flush=True)


class DirectTransport:
    def __init__(self, runtime):
        self.runtime = runtime
        self.lock = threading.RLock()

    def cli(self, op, *args, timeout):
        result = self.runtime.colab(op, "-s", self.runtime.cfg.session, *args, timeout=timeout)
        if result.returncode:
            raise RuntimeError(f"Colab {op} failed")
        return result.stdout or ""

    def request(self, method, path, data=None, headers=None, timeout=120):
        # The CLI talks to one kernel. Keep each upload and its submission together.
        with self.lock:
            if self.runtime.state != "ready":
                raise RuntimeError("the GPU runtime is not running")
            stem = re.fullmatch(r"/jobs/([0-9a-f]{32})/([a-z_]+\.flac)", path)
            if method == "GET" and stem:
                return self.download(*stem.groups(), timeout=timeout)
            if (method, path) not in (("POST", "/drive"), ("POST", "/separate?async=1")) and not (
                    method in ("GET", "DELETE") and re.fullmatch(r"/jobs/[0-9a-f]{32}", path)):
                raise ValueError("unknown runtime operation")

            remote, digest = None, None
            if data is not None:
                # The Drive grant and audio bytes never enter notebook source or CLI arguments.
                remote = "/content/audphyo/" + uuid.uuid4().hex
                with tempfile.TemporaryDirectory() as folder:
                    if isinstance(data, Path):
                        local = data
                    else:
                        local = Path(folder) / "payload"
                        local.write_bytes(data)
                    with local.open("rb") as stream:
                        digest = hashlib.file_digest(stream, "sha256").hexdigest()
                    self.cli("upload", str(local), remote, timeout=timeout)

            # Pass only JSON literals into a fixed helper. Never execute server response text.
            args = json.dumps([method, path, dict(headers or {}), remote, digest])
            with tempfile.NamedTemporaryFile("w", suffix=".py") as script:
                script.write("import json\n" + inspect.getsource(kernel_request))
                script.write(f"\nkernel_request(*json.loads({args!r}))\n")
                script.flush()
                output = self.cli("exec", "-f", script.name, "--timeout", str(min(100, timeout)),
                                  timeout=min(120, timeout + 10))
            match = re.search(r"AUDPHYO_RESPONSE_([a-zA-Z0-9+/=\s]+)_END", output)
            if not match:
                raise RuntimeError("Colab did not confirm the operation")
            status, state = json.loads(base64.b64decode(match[1]))
            if status != 200 and status != 202:
                raise urllib.error.HTTPError(path, status, "runtime request failed", {}, io.BytesIO(b"{}"))
            return io.BytesIO(json.dumps(state).encode())

    def download(self, job, name, timeout):
        # The separation worker uses TMPDIR=/content/audphyo. Keep fallback transfers
        # on disk and stream them to clients, so three large stems fit in relay memory.
        remote = f"/content/audphyo/audphyo-server/{job}/{name}"
        with tempfile.TemporaryDirectory() as folder:
            local = Path(folder) / name
            self.cli("download", remote, str(local), timeout=timeout)
            with local.open("rb") as check:
                if check.read(4) != b"fLaC":
                    raise RuntimeError("Colab returned an invalid stem")
            stream = local.open("rb")
            stream.headers = {"Content-Length": str(local.stat().st_size)}
            return stream
