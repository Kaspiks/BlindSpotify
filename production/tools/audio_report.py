#!/usr/bin/env python3
"""Measures sound files: loudness, peaks, dynamics, silence.  audio_report.py --for film|voice|effect|music FILE…
Exits with 1 when something is outside its range. It measures; it cannot tell whether something sounds good."""
import argparse, json, re, subprocess, sys

# Loudness in LUFS, loudest true peak in dBTP, least loudness range in LU, longest silence in seconds.
RANGES = {
    "film": {"lufs": (-17, -13), "peak": -1.0, "lra": 4, "silence": 2.0},
    "voice": {"lufs": (-20, -14), "peak": -1.0, "lra": 0, "silence": 1.2},
    "music": {"lufs": (-22, -12), "peak": -1.0, "lra": 0, "silence": 1.0},
    "effect": {"lufs": None, "peak": -1.0, "lra": 0, "silence": 0.4},
}


def measure(path):
    run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-vn", "-af", "silencedetect=n=-50dB:d=0.25,ebur128=peak=true:framelog=quiet", "-f", "null", "-"], capture_output=True, text=True)
    if run.returncode:
        raise ValueError(f"{path}: ffmpeg cannot read it")
    out = run.stderr
    last = lambda pattern: (re.findall(pattern, out) or [None])[-1]
    number = lambda text: None if text is None or "inf" in text or "nan" in text else float(text)
    dur = re.search(r"Duration: (\d+):(\d+):([\d.]+)", out)
    lufs = number(last(r"I:\s+(-?[\d.]+|-inf|nan) LUFS"))
    return {
        "file": path, "seconds": round(int(dur[1]) * 3600 + int(dur[2]) * 60 + float(dur[3]), 2),
        "lufs": None if lufs == -70 else lufs,  # -70 means silent, or too short to measure
        "lra": number(last(r"LRA:\s+(-?[\d.]+|nan) LU")),
        "peak": number(last(r"Peak:\s+(-?[\d.]+|-inf) dBFS")),
        "silence": max([float(x) for x in re.findall(r"silence_duration: ([\d.]+)", out)] or [0.0]),
    }


def problems(m, use):
    r, found = RANGES[use], []
    if m["peak"] is None:
        return ["it is silent"]
    if r["lufs"] and m["lufs"] is not None and not r["lufs"][0] <= m["lufs"] <= r["lufs"][1]:
        found.append(f"loudness {m['lufs']} LUFS, wanted {r['lufs'][0]} to {r['lufs'][1]}")
    if m["peak"] > r["peak"]:
        found.append(f"peak {m['peak']} dBTP, may clip")
    if m["lra"] is not None and m["lra"] < r["lra"]:
        found.append(f"loudness range {m['lra']} LU: flat, nothing stands out")
    if m["silence"] > r["silence"]:
        found.append(f"{m['silence']:.1f} s of silence")
    return found


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--for", dest="use", choices=RANGES, required=True)
    p.add_argument("--json", action="store_true")
    p.add_argument("files", nargs="+")
    a = p.parse_args()
    bad = False
    for f in a.files:
        try:
            m = measure(f)
        except ValueError as e:
            sys.exit(str(e))
        m["problems"] = problems(m, a.use)
        bad |= bool(m["problems"])
        print(json.dumps(m) if a.json else f"{f}: {m['seconds']} s, {m['lufs']} LUFS, range {m['lra']} LU, peak {m['peak']} dBTP\n  " + ("\n  ".join(m["problems"]) or "within range"))
    sys.exit(bad)
