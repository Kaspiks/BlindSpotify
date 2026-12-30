#!/usr/bin/env python3
"""Writes the cue sheet of the whole film.  how-to-play.py RECORDINGS SONGS EFFECTS [VOICES] > cues.json
SONGS holds invincible/ and butterfly/ with their parts. VOICES holds one file per line, named as in src/plan.json.
Where the blind is seen the song plays the seconds the slats were moving to; elsewhere it simply goes on."""
import json, sys
from pathlib import Path

plan = json.loads((Path(__file__).parent.parent / "src/plan.json").read_text())
recordings, songs, effects = (Path(p).resolve() for p in sys.argv[1:4])
voices = Path(sys.argv[4]).resolve() if len(sys.argv) > 4 else None
DRUMS = {"kick", "snare", "hats", "drums"}
scenes, tracks = plan["scenes"], []
taken = {n: json.loads((recordings / f"{n}.json").read_text()) for n in ("idea", "open-room", "join", "round", "play-a-card", "last")}

def heard(name, second):
    """Second of the song at that second of the recording."""
    s = min(taken[name]["songStarts"], key=lambda s: abs(s["filmAt"]))
    return s["offset"] - s["filmAt"] + second

def cue(name, which):
    return next(c["at"] for c in taken[name]["cues"] if c["name"] == which)

def song(folder, at, to, start, gain, without=(), fade=0.05):
    for f in sorted((songs / folder).glob("*.mp3")):
        end = without[1] if without and f.stem in DRUMS else to
        tracks.append({"file": str(f), "bus": "music", "at": round(at, 3), "from": round(start, 3), "to": round(start + end - at, 3), "fade": fade, "gain": gain})

def effect(name, at, gain=0):
    tracks.append({"file": str(effects / f"{name}.wav"), "bus": "effect", "at": round(at, 3), "gain": gain})

def film(scene, which, recording=None):
    return scenes[scene]["at"] - scenes[scene]["from"] + cue(recording or scene, which)

idea = heard("idea", scenes["idea"]["from"])
song("invincible", 0, scenes["open-room"]["at"], idea, -5)
song("invincible", scenes["open-room"]["at"], scenes["round"]["at"], idea + scenes["open-room"]["at"], -8)
# The song stops dead on "Nope" and comes back red. It is quiet again just before the blind opens.
wrong, steal, right = (film("steal", c, "round") for c in ("wrong", "steal", "right"))
at_steal = lambda second: heard("round", second - scenes["steal"]["at"] + scenes["steal"]["from"])
song("invincible", scenes["round"]["at"], wrong, heard("round", 0), -5)
song("invincible", wrong + 1.1, right - 0.3, at_steal(wrong + 1.1), -5)
# No slats to follow once the blind is open: the answer lands on a beat that comes after a pause.
song("invincible", right + 0.05, scenes["play-a-card"]["at"], 32.8, -2, fade=0.01)
card = scenes["play-a-card"]["at"]
out = card + cue("play-a-card", "drums-out")
song("invincible", card, scenes["play-a-card"]["to"], heard("play-a-card", 0), -5, without=("drums", out + 0.12), fade=0.12)
song("butterfly", scenes["timeline"]["at"], scenes["last"]["at"], 24, -5)
song("butterfly", scenes["last"]["at"], plan["shut"] + 0.1, heard("last", scenes["last"]["from"]), -5)

effect("place", film("open-room", "pick"), -4); effect("start", film("open-room", "open"), -2)
effect("join", film("join", "leo"), -2); effect("join", film("join", "maya"), -2)
effect("wrong", wrong); effect("steal", steal); effect("reveal", right); effect("points", right + 1.3)
effect("place", card + cue("play-a-card", "grab"), -4); effect("card", out + 0.42, 3)
effect("place", scenes["timeline"]["at"] + 1, -3); effect("win", scenes["win"]["at"], -3)
for i in range(5): effect("place", plan["shut"] + 0.15 + i * 0.05, 2)
if voices:
    for v in plan["voice"]: tracks.append({"file": str(voices / f"{v['id']}.wav"), "bus": "voice", "at": v["at"], "gain": 0})
json.dump({"seconds": plan["seconds"], "tracks": tracks}, sys.stdout, indent=1)
