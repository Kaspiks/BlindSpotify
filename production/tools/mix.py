#!/usr/bin/env python3
"""Mixes a film from a cue sheet.  mix.py cues.json out.wav
cues.json: {"seconds": 60, "tracks": [{"file": "a.mp3", "bus": "voice", "at": 1.2, "gain": 0, "from": 0, "to": 5, "fade": 0.02}]}
Buses: voice, music, effect. Music steps back while the voice speaks. "at" is film time; "from" and "to" are in the file; gain is dB.
A gap in the music can be a cue of its own: end one track and start the next later."""
import json, subprocess, sys
from pathlib import Path


def graph(sheet, base):
    inputs, parts, buses = [], [], {"voice": [], "music": [], "effect": []}
    for i, t in enumerate(sheet["tracks"]):
        if t["bus"] not in buses:
            raise ValueError(f"track {i}: unknown bus {t['bus']}")
        file = (base / t["file"]).resolve()
        if not file.exists():
            raise ValueError(f"track {i}: {t['file']} is missing")
        inputs += ["-i", str(file)]
        start, end, fade = t.get("from", 0), t.get("to"), t.get("fade", 0.01)
        chain = [f"atrim=start={start}" + (f":end={end}" if end is not None else ""), "asetpts=PTS-STARTPTS", "aformat=sample_rates=48000:channel_layouts=stereo", f"volume={t.get('gain', 0)}dB", f"afade=t=in:d={fade}"]
        if end is not None:
            chain.append(f"afade=t=out:st={max(0, end - start - fade)}:d={fade}")
        chain.append(f"adelay={round(t['at'] * 1000)}:all=1")
        parts.append(f"[{i}:a]{','.join(chain)}[t{i}]")
        buses[t["bus"]].append(f"[t{i}]")
    length = sheet["seconds"]
    for name, tracks in buses.items():
        join = f"{''.join(tracks)}amix=inputs={len(tracks)}:normalize=0:duration=longest," if tracks else "anullsrc=r=48000:cl=stereo,"
        parts.append(f"{join}apad,atrim=end={length}[{name}]")
    # Spoken words are evened out and lifted; the song goes about 12 dB down under them and comes back without a jump.
    parts += ["[voice]highpass=f=80,acompressor=threshold=0.05:ratio=3:attack=6:release=140:makeup=1,volume=13dB,alimiter=limit=0.8:level=0,asplit[say][key]", "[music][key]sidechaincompress=threshold=0.035:ratio=8:attack=20:release=700:makeup=1[bed]",
              "[bed][effect][say]amix=inputs=3:normalize=0,alimiter=limit=0.84:level=0[out]"]
    return inputs, ";".join(parts)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    sheet = Path(sys.argv[1])
    try:
        inputs, filters = graph(json.loads(sheet.read_text()), sheet.parent)
    except ValueError as e:
        sys.exit(str(e))
    sys.exit(subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", filters, "-map", "[out]", "-c:a", "pcm_s24le", sys.argv[2]]).returncode)


if __name__ == "__main__":
    main()
