"""Slows a sound down the way the game does it: like a record under a finger, so it also gets deeper."""
import subprocess, wave
from pathlib import Path
import numpy as np

HZ = 48000

def bend(file, to, at, rate, seconds, start=0.0, glide=0.15):
    """Reads `file` from second `start`; `at` seconds later its speed goes from 1 to `rate`. Writes `seconds` of it."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(max(0, start)), "-i", str(file), "-f", "f32le", "-ar", str(HZ), "-ac", "2", "-"], check=True, capture_output=True).stdout
    sound = np.frombuffer(raw, np.float32).reshape(-1, 2)
    t = np.arange(int(seconds * HZ)) / HZ
    late = np.maximum(0, t - at)
    # The same curve as `positionAt` in app/javascript/live_room/tv/tvAudio.ts.
    where = np.where(t < at, t, at + rate * late + (1 - rate) * glide * (1 - np.exp(-late / glide))) * HZ
    out = np.stack([np.interp(where, np.arange(len(sound)), sound[:, i], right=0) for i in (0, 1)], 1)
    Path(to).parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(to), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(HZ)
        w.writeframes((np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
    return Path(to)
