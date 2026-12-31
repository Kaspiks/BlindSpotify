#!/usr/bin/env python3
"""Mixes a film from a cue sheet.  mix.py cues.json out.wav
cues.json: {"seconds": 60, "tracks": [{"file": "a.mp3", "bus": "voice", "at": 1.2, "gain": 0, "from": 0, "to": 5, "fade": 0.02}]}
Buses: voice, music, effect. Music steps back where the voice is, and for a moment under every effect. "at" is film time; "from" and "to" are in the file; gain is dB.
A track's "mud" is taken off around 280 Hz, in dB, for a voice that sounds boxy. "punch" is for drums: the hit passes, what follows is held back.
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
        if t.get("mud"):
            chain.append(f"equalizer=f=280:t=o:w=1.4:g=-{t['mud']}")
        if t.get("punch"):
            chain.append("acompressor=threshold=0.06:ratio=3.5:attack=22:release=70:knee=2:makeup=1.7")
        if end is not None:
            chain.append(f"afade=t=out:st={max(0, end - start - fade)}:d={fade}")
        chain.append(f"adelay={round(t['at'] * 1000)}:all=1")
        parts.append(f"[{i}:a]{','.join(chain)}[t{i}]")
        buses[t["bus"]].append(f"[t{i}]")
    length = sheet["seconds"]
    for name, tracks in buses.items():
        join = f"{''.join(tracks)}amix=inputs={len(tracks)}:normalize=0:duration=longest," if tracks else "anullsrc=r=48000:cl=stereo,"
        parts.append(f"{join}apad,atrim=end={length}[{name}]")
    # Spoken words lose the boxy part around 300 Hz and get their consonants back; the slow attack lets those through.
    parts += ["[voice]highpass=f=80,equalizer=f=310:t=o:w=1.3:g=-3.5,equalizer=f=4200:t=o:w=1.4:g=3,treble=g=3.5:f=8500,acompressor=threshold=0.05:ratio=3:attack=12:release=120:makeup=1,"
              "volume=13dB,alimiter=limit=0.8:level=0,asplit=5[say][key1][key2][key3][key4]",
              # Effects push the music away for a blink, so each one lands in a hole; words push the effects a little.
              "[effect]asplit[fx][push]", "[fx][key4]sidechaincompress=threshold=0.08:ratio=1.7:attack=8:release=160:makeup=1[hits]",
              "[music]highpass=f=34,bass=g=-2:f=75,equalizer=f=300:t=o:w=1.2:g=-2,treble=g=1.5:f=7000[clean]", "[clean][push]sidechaincompress=threshold=0.03:ratio=3:attack=1:release=130:makeup=1[open]",
              # Words push the music away where words are, in the middle. Bass and cymbals keep more of the groove, and all of it is back within a third of a second.
              "[open]acrossover=split=250 5500:order=4th[low][middle][high]",
              "[low][key1]sidechaincompress=threshold=0.05:ratio=3:attack=15:release=220:makeup=1[l]",
              "[middle][key2]sidechaincompress=threshold=0.03:ratio=4:attack=8:release=260:makeup=1[m]",
              "[high][key3]sidechaincompress=threshold=0.05:ratio=2.5:attack=8:release=200:makeup=1[h]",
              "[l][m][h][hits][say]amix=inputs=5:normalize=0,alimiter=limit=0.84:attack=3:release=60:level=0[out]"]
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
