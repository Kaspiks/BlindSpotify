#!/usr/bin/env python3
"""Turns ElevenLabs letter timings into captions.  captions.py line.json --at 1.2 [--words] > line.vtt
Audio tags such as [whispers] are left out. Warns above 20 letters a second, which is too fast to read."""
import argparse, json, sys


def words(timing):
    out, word, start, end, tag = [], "", None, 0.0, 0
    for c, a, b in zip(timing["characters"], timing["character_start_times_seconds"], timing["character_end_times_seconds"]):
        if c == "[":
            tag += 1
        elif c == "]" and tag:
            tag -= 1
        elif tag:
            continue
        elif c.isspace():
            if word:
                out.append((word, start, end))
            word, start = "", None
        else:
            start = a if start is None else start
            word, end = word + c, b
    return out + ([(word, start, end)] if word else [])


def lines(spoken, most=38):
    out, now = [], []
    for w in spoken:
        if now and len(" ".join(x[0] for x in now + [w])) > most:
            out.append(now)
            now = []
        now.append(w)
        if w[0][-1] in ".?!":
            out.append(now)
            now = []
    return out + ([now] if now else [])


def stamp(s):
    ms = round(s * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("timing")
    p.add_argument("--at", type=float, default=0)
    p.add_argument("--words", action="store_true", help="JSON with each word, for captions that light up")
    a = p.parse_args()
    spoken = [(w, s + a.at, e + a.at) for w, s, e in words(json.load(open(a.timing)))]
    if a.words:
        sys.exit(print(json.dumps([{"word": w, "from": round(s, 3), "to": round(e, 3)} for w, s, e in spoken])))
    print("WEBVTT\n")
    for line in lines(spoken):
        text, start, end = " ".join(w[0] for w in line), line[0][1], line[-1][2]
        if len(text) / max(0.1, end - start) > 20:
            print(f"too fast to read: {text}", file=sys.stderr)
        print(f"{stamp(start)} --> {stamp(end)}\n{text}\n")
