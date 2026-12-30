#!/usr/bin/env python3
"""Writes the cue sheet of the whole film.  how-to-play.py RECORDINGS SONGS EFFECTS [VOICES] > cues.json
SONGS holds a folder with the parts of each song: borderline/, drop/ (the same song, cut so its drop meets the card), airplane/ and butterfly/. VOICES holds one file per line, named as in src/plan.json.
Where the blind is seen the song plays the seconds the slats were moving to; elsewhere it simply goes on."""
import json, sys
from pathlib import Path
from bend import bend

plan = json.loads((Path(__file__).parent.parent / "src/plan.json").read_text())
recordings, songs, effects = (Path(p).resolve() for p in sys.argv[1:4])
voices = Path(sys.argv[4]).resolve() if len(sys.argv) > 4 else None
BACK = 11  # As in src/PlayACard.tsx
CRASH = 0.5  # Seconds into p-crash.wav at which it hits
DRUMS = {"kick", "snare", "hats", "drums"}
scenes, tracks = plan["scenes"], []
taken = {n: json.loads((recordings / f"{n}.json").read_text()) for n in ("idea", "open-room", "join", "round", "play-a-card", "slow-down", "last")}

def heard(name, second):
    """Second of the song at that second of the recording."""
    s = min(taken[name]["songStarts"], key=lambda s: abs(s["filmAt"]))
    return s["offset"] - s["filmAt"] + second

def cue(name, which):
    return next(c["at"] for c in taken[name]["cues"] if c["name"] == which)

def song(folder, at, to, start, gain, fade=0.05, parts=lambda name: True):
    for f in sorted((songs / folder).glob("*.mp3")):
        if parts(f.stem): tracks.append({"file": str(f), "bus": "music", "at": round(at, 3), "from": round(start, 3), "to": round(start + to - at, 3), "fade": fade, "gain": gain})

def effect(name, at, gain=0):
    tracks.append({"file": str(effects / f"{name}.wav"), "bus": "effect", "at": round(at, 3), "gain": gain})

def film(scene, which, recording=None):
    return scenes[scene]["at"] - scenes[scene]["from"] + cue(recording or scene, which)

idea = heard("idea", scenes["idea"]["from"])
song("borderline", 0, scenes["open-room"]["at"], idea, -5)
song("borderline", scenes["open-room"]["at"], scenes["round"]["at"], idea + scenes["open-room"]["at"], -8)
# The song stops dead on "Nope" and comes back red. It is quiet again just before the blind opens.
wrong, steal, right = (film("steal", c, "round") for c in ("wrong", "steal", "right"))
at_steal = lambda second: heard("round", second - scenes["steal"]["at"] + scenes["steal"]["from"])
song("borderline", scenes["round"]["at"], wrong, heard("round", 0), -5)
song("borderline", wrong + 1.1, right - 0.3, at_steal(wrong + 1.1), -5)
# No slats to follow once the blind is open: the answer lands on a beat that comes after a pause.
song("borderline", right + 0.05, scenes["play-a-card"]["at"], 40.3, -2, fade=0.01)
card = scenes["play-a-card"]["at"]
out = card + cue("play-a-card", "drums-out")
later = card + cue("play-a-card", "later")
back = card + BACK
drums, others = (lambda n: n in DRUMS), (lambda n: n not in DRUMS)
song("drop", card, out, heard("play-a-card", 0), -5, 0.02)
song("drop", out, later - 0.12, heard("play-a-card", out - card), -5, 0.02, others)
# The film leaves out nine of the fifteen seconds. The song holds its breath there, and everything comes back at once.
song("drop", back, card + 13, heard("play-a-card", BACK) + sum(s["seconds"] for s in taken["play-a-card"]["skips"]), -2, 0.01)
slow = scenes["slow-down"]
for f in sorted((songs / "airplane").glob("*.mp3")):
    bent = bend(f, songs / "bent" / f"{f.stem}.wav", cue("slow-down", "slow"), 0.75, slow["to"] - slow["at"], start=heard("slow-down", 0))
    tracks.append({"file": str(bent), "bus": "music", "at": slow["at"], "gain": -4, "fade": 0.03})
song("butterfly", scenes["timeline"]["at"], scenes["last"]["at"], 24, -5)
song("butterfly", scenes["last"]["at"], plan["shut"] + 0.1, heard("last", scenes["last"]["from"]), -5)

effect("place", film("open-room", "pick"), -4); effect("start", film("open-room", "open"), -2)
effect("join", film("join", "leo"), -2); effect("join", film("join", "maya"), -2)
effect("wrong", wrong); effect("steal", steal); effect("reveal", right); effect("points", right + 1.3)
effect("place", card + cue("play-a-card", "grab"), -4); effect("card", out + 0.42, 3)
effect("p-rip", out - 0.03, 3); effect("p-deflate", out + 0.3); effect("p-crash", back - CRASH, 4)
effect("card", slow["at"] + cue("slow-down", "slow") + 0.42, 2)
effect("place", scenes["timeline"]["at"] + 1, -3); effect("win", scenes["win"]["at"], -3)
for i in range(5): effect("place", plan["shut"] + 0.15 + i * 0.05, 2)
if voices:
    for v in plan["voice"]:
        file = voices / f"{v['id']}.wav"
        if "slow" in v: file = bend(file, songs / "bent" / file.name, 0.35, v["slow"], plan["lengths"][v["id"]], glide=0.5)
        tracks.append({"file": str(file), "bus": "voice", "at": v["at"], "gain": 0})
json.dump({"seconds": plan["seconds"], "tracks": tracks}, sys.stdout, indent=1)
