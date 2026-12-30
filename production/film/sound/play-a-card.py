#!/usr/bin/env python3
"""Writes the cue sheet for "Play a card" from its recording.  play-a-card.py RECORDING.json SONG_FOLDER EFFECTS_FOLDER > cues.json
The song plays the same seconds as in the recording, so the slats move with what is heard."""
import json, sys
from pathlib import Path

recording, song, effects = json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2]).resolve(), Path(sys.argv[3]).resolve()
DRUMS = {"kick", "snare", "hats", "drums"}
# Where the song was at the film's first picture.
first = min(recording["songStarts"], key=lambda s: abs(s["filmAt"]))
start = first["offset"] - first["filmAt"]
seconds, cue = recording["seconds"], {c["name"]: c["at"] for c in recording["cues"]}
# Drums leave where the game took them away, softly enough not to click.
tracks = [{"file": str(f), "bus": "music", "at": 0, "from": round(start, 3), "to": round(start + (cue["drums-out"] + 0.12 if f.stem in DRUMS else seconds), 3), "fade": 0.12, "gain": -1} for f in sorted(song.glob("*.mp3"))]
tracks.append({"file": str(effects / "card.wav"), "bus": "effect", "at": round(cue["drums-out"] + 0.42, 3), "gain": 3})
tracks.append({"file": str(effects / "place.wav"), "bus": "effect", "at": round(cue["grab"], 3), "gain": -4})
json.dump({"seconds": seconds, "tracks": tracks}, sys.stdout, indent=1)
