#!/usr/bin/env python3
"""Finds stutter: pictures that repeat in the middle of movement.  video_pacing.py FILE [--from S] [--to S] [--crop W:H:X:Y]
A still scene is fine. A repeat with movement just before and after it is a dropped picture. Exits with 1 above 1 %."""
import argparse, subprocess, sys
import numpy as np

W, H = 320, 180


def differences(path, start=0, end=None, crop=None):
    cut = ["-ss", str(start)] + (["-t", str(end - start)] if end else [])
    vf = (f"crop={crop}," if crop else "") + f"scale={W}:{H}:flags=area,format=gray"
    run = subprocess.Popen(["ffmpeg", "-v", "error", *cut, "-i", path, "-an", "-vf", vf, "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    last, out = None, []
    while len(raw := run.stdout.read(W * H)) == W * H:
        now = np.frombuffer(raw, np.uint8).astype(np.int16)
        if last is not None:
            out.append(float(np.abs(now - last).mean()))
        last = now
    run.stdout.close()
    if run.wait():
        sys.exit("ffmpeg cannot read this file")
    return np.array(out)


def dropped(diff, around=4, share=0.12, least=0.15):
    """Indexes where the picture stands still although its neighbours move."""
    found = []
    for i in range(around, len(diff) - around):
        near = np.median(np.concatenate([diff[i - around:i], diff[i + 1:i + 1 + around]]))
        if near > least and diff[i] < near * share:
            found.append(i + 1)
    return found


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("file")
    p.add_argument("--from", dest="start", type=float, default=0)
    p.add_argument("--to", dest="end", type=float)
    p.add_argument("--crop")
    a = p.parse_args()
    rate = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=avg_frame_rate", "-of", "csv=p=0", a.file], capture_output=True, text=True).stdout.strip().strip(",")
    top, _, low = rate.partition("/")
    fps = float(top) / float(low or 1)
    diff = differences(a.file, a.start, a.end, a.crop)
    bad = dropped(diff)
    print(f"{len(diff) + 1} pictures at {fps:g} a second, {len(bad)} dropped ({100 * len(bad) / max(1, len(diff)):.1f} %)")
    worst = {}
    for i in bad:
        worst[int(a.start + i / fps)] = worst.get(int(a.start + i / fps), 0) + 1
    for second, n in sorted(worst.items(), key=lambda x: -x[1])[:8]:
        print(f"  second {second}: {n}")
    sys.exit(len(bad) > 0.01 * len(diff))
