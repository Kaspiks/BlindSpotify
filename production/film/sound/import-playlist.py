#!/usr/bin/env python3
"""Writes the cue sheet of the film about importing.  import-playlist.py RECORDINGS TUNE EFFECTS [--songs SONGS] [--voices VOICES] > cues.json
TUNE holds the parts and clicks written by band.py: that version may be shown to everybody. With --songs the parts of the commercial songs play instead, laid out as
for how-to-play.py: that version is only for people who are signed in. Both change at the same moments, when something happens in the picture."""
import argparse, json, sys
from pathlib import Path

ask = argparse.ArgumentParser(description=__doc__)
for name in ("recordings", "tune", "effects"): ask.add_argument(name, type=Path)
ask.add_argument("--songs", type=Path); ask.add_argument("--voices", type=Path)
o = ask.parse_args()
plan = json.loads((Path(__file__).parent.parent / "src/import-plan.json").read_text())
taken = {c["name"]: c["at"] for c in reversed(json.loads((o.recordings / "import.json").read_text())["cues"])}
start = plan["scenes"]["import"]["at"]
film = lambda name: start + taken[name]
tracks, BAR = [], 60 / 108 * 4
beat = lambda at: round(at / (BAR / 8)) * BAR / 8
DRUMS, LOW = {"kick", "snare", "hats", "drums"}, {"kick", "snare", "hats", "drums", "bass"}

def play(folder, at, to, begin, gain, only=None):
    for f in sorted([*folder.glob("*.mp3"), *folder.glob("*.wav")]):
        if only is None or f.stem in only: tracks.append({"file": str(f.resolve()), "bus": "music", "at": round(at, 3), "from": round(begin, 3), "to": round(begin + to - at, 3), "fade": 0.03, "gain": gain + (5 if o.songs else -2), "punch": f.stem in DRUMS})

def effect(name, at, gain=0): tracks.append({"file": str(((o.tune if name in ("press", "land") else o.effects) / f"{name}.wav").resolve()), "bus": "effect", "at": round(at, 3), "gain": gain})

wait, done, years, saved = film("import") + 0.3, film("done"), film("years"), film("saved")
alone, cards, table, wrong, shut = 50.4, plan["scenes"]["cards"]["at"], plan["scenes"]["table"]["at"], 71.3, plan["shut"]
if o.songs:
    songs = o.songs
    play(songs / "borderline", 0, wait, 0, -7)
    play(songs / "borderline", wait, done - 0.5, wait, -7, DRUMS)
    play(songs / "borderline", done, film("potato"), 40.4, -6)
    play(songs / "borderline", film("copy"), saved, 40.4 + film("copy") - done, -8)
    play(songs / "drop", saved + 0.05, alone, 19.05, -4)
    play(songs / "butterfly", cards + 0.3, table + 0.3, 0, -7)
    play(songs / "butterfly", table + 0.3, 67.7, table - cards, -8, LOW)
    play(songs / "butterfly", 68.2, wrong, 68.2 - cards - 0.3, -7)
    play(songs / "butterfly", 72.4, shut + 0.1, 72.4 - cards - 0.3, -6)
else:
    # One tune from the first to the last second. Parts come and go with the story, always on a beat.
    part = lambda at, to, gain, only=None: play(o.tune, beat(at), beat(to), beat(at), gain, only)
    part(0, 9.7, 2, {"drums", "bass", "melody"})
    part(9.7, wait, 2, {"drums", "bass", "guitar"})
    part(wait, done - 0.4, 0, {"drums"})
    part(done, film("potato"), 2)
    part(film("copy"), saved, 1, {"drums", "bass", "guitar", "melody"})
    part(saved, alone, 3)
    part(alone, cards, 0, {"melody"})
    part(cards, table, 2, {"drums", "bass", "guitar", "melody"})
    part(table, 67.7, 2, {"bass", "drums"})
    part(68.2, wrong, 2, {"drums", "bass", "guitar", "vocals"})
    part(72.4, shut + 0.1, 3)

effect("press", 4.5, 0); effect("press", 5.4, 0); effect("coin", 5.55, -4)
for name in ("open", "paste", "genre", "years", "type", "copy", "answer", "fill"): effect("press", film(name), 0)
effect("start", film("import"), -2); effect("reveal", done, 0); effect("points", done + 0.25, -2)
effect("wrong", film("potato"), 0); effect("flip", 41.0, -2); effect("coin", film("fill") + 0.15, -3); effect("correct", saved, -1)
effect("join", 48.4, -3); effect("card", alone, 0)
effect("press", 55.9, 0); effect("card", 56.0, 0); effect("flip", 56.8, 0); effect("p-rip", 57.1, 2); effect("join", 59.2, -4); effect("flip", 60.8, 2); effect("points", 61.4, -3)
for i in range(4): effect("land", 63.3 + i * 0.15, -2); effect("tick", 65.8 + i * 0.12, -4)
effect("start", 67.7, -4); effect("reveal", 70.5, -3); effect("wrong", wrong + 0.1, -1); effect("correct", 72.1, -3)
for i in range(5): effect("land", shut + 0.15 + i * 0.05, 0)
if o.voices:
    for v in plan["voice"]: tracks.append({"file": str((o.voices / f"{v['id']}.wav").resolve()), "bus": "voice", "at": v["at"], "gain": 0, "mud": 3 if v["id"].endswith("-c") else 0})
json.dump({"seconds": plan["seconds"], "tracks": tracks}, sys.stdout, indent=1)
