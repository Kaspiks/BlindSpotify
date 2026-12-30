#!/usr/bin/env python3
"""Writes the cue sheet of the whole film.  how-to-play.py RECORDINGS SONGS EFFECTS [VOICES] > cues.json
SONGS holds a folder with the parts of each song: borderline/, drop/ (the same song, cut so its drop meets the card), airplane/ and butterfly/. VOICES holds one file per line, named as in src/plan.json.
The song only changes when somebody in the game does something. While the blind is shut it plays the seconds the slats were moving to."""
import json, sys
from pathlib import Path
from bend import bend

plan = json.loads((Path(__file__).parent.parent / "src/plan.json").read_text())
recordings, songs, effects = (Path(p).resolve() for p in sys.argv[1:4])
voices = Path(sys.argv[4]).resolve() if len(sys.argv) > 4 else None
BACK = 11.2  # As in src/PlayACard.tsx
CRASH, RIP = 0.1, 0.5  # Seconds into the file at which each of them hits
DRUMS = {"kick", "snare", "hats", "drums"}
scenes, tracks = plan["scenes"], []
taken = {n: json.loads((recordings / f"{n}.json").read_text()) for n in scenes}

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

def film(scene, which):
    return scenes[scene]["at"] - scenes[scene]["from"] + cue(scene, which)

def begins(scene):
    """Film second at which the song begins after somebody pressed Start. Later entries are the rest of the same song taking over."""
    return scenes[scene]["at"] - scenes[scene]["from"] + min(s["filmAt"] for s in taken[scene]["songStarts"] if s["filmAt"] >= cue(scene, "start") - 0.5)

GLIDE = plan["glide"]
# One song from the first picture until Leo presses Start.
idea, lobby, start = heard("idea", scenes["idea"]["from"]), scenes["open-room"]["at"], film("first-game", "start")
song("borderline", 0, lobby, idea, -5)
song("borderline", lobby, start, idea + lobby, -9)
# Then it begins from its first second, stops dead on "Nope" and comes back red.
wrong, steal, right = (film("first-game", c) for c in ("wrong", "steal", "right"))
first = begins("first-game")
song("borderline", first, wrong, 0, -5)
song("borderline", wrong + 1.1, right - 0.3, wrong + 1.1 - first, -5)
# No slats to follow once the blind is open: the answer lands on a beat that comes after a pause.
card = scenes["play-a-card"]["at"]
song("borderline", right + 0.05, card + 0.1, 40.4, -2, 0.01)
out, later, back = card + cue("play-a-card", "drums-out"), card + cue("play-a-card", "later"), card + BACK
slow = scenes["slow-down"]["at"]
drums, others = (lambda n: n in DRUMS), (lambda n: n not in DRUMS)
song("drop", card + 0.1, out, heard("play-a-card", 0.1), 3, 0.02)
song("drop", out, later - 0.12, heard("play-a-card", out - card), -9, 0.02, others)
# The film leaves out nine of the fifteen seconds. The song holds its breath there and comes back where its next part begins.
song("drop", back, slow + GLIDE / 2, 19.05, -2, 0.01)
# The slow song gets its speed back when Maya wins, and stays until the next game is started.
won, again = scenes["next-game"]["at"] + 0.1, film("next-game", "start")
for f in sorted((songs / "airplane").glob("*.mp3")):
    bent = bend(f, songs / "bent" / f"{f.stem}.wav", [(cue("slow-down", "slow"), 0.75), (won + 0.2 - slow, 1)], again - slow + 0.5, start=heard("slow-down", 0))
    tracks.append({"file": str(bent), "bus": "music", "at": slow + GLIDE / 2, "from": GLIDE / 2, "to": round(won + 0.4 - slow, 3), "gain": -9, "fade": 0.05})
    tracks.append({"file": str(bent), "bus": "music", "at": round(won + 0.35, 3), "from": round(won + 0.35 - slow, 3), "to": round(again - slow, 3), "gain": -11, "fade": 0.05})
song("butterfly", begins("next-game"), plan["shut"] + 0.1, 0, -5)

effect("place", film("open-room", "pick"), -4); effect("start", film("open-room", "open"), -2)
effect("join", film("first-game", "leo"), -2); effect("join", film("first-game", "maya"), -2)
effect("start", start); effect("start", again)
effect("wrong", wrong); effect("steal", steal); effect("reveal", right); effect("points", right + 1.3)
effect("place", card + cue("play-a-card", "grab"), -4); effect("card", out + 0.42, 3)
effect("p-rip", out + 0.02 - RIP, 9); effect("p-deflate", out + 0.3, 8); effect("p-crash", back - CRASH, 4)
effect("card", slow + cue("slow-down", "slow") + 0.42, 2)
effect("win", won + 0.3, -3); effect("flip", film("next-game", "timeline")); effect("flip", film("next-game", "year"))
for i in range(5): effect("place", plan["shut"] + 0.15 + i * 0.05, 2)
if voices:
    for v in plan["voice"]:
        file, part = voices / f"{v['id']}.wav", {}
        if "slow" in v: file = bend(file, songs / "bent" / file.name, [(0.35, v["slow"])], plan["lengths"][v["id"]], glide=0.5)
        if "cut" in v: part = {"from": v["cut"][0], "to": v["cut"][1]}
        tracks.append({"file": str(file), "bus": "voice", "at": v["at"], "gain": 0, **part})
json.dump({"seconds": plan["seconds"], "tracks": tracks}, sys.stdout, indent=1)
