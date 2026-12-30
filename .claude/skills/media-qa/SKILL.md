---
name: media-qa
description: "Checks finished BlindJam films and sounds before they go live: stutter, clipping, silence, captions, facts, leaks, sizes. Use as the last step before showing media to the owner or publishing it."
---

# Media quality check

## Machine
```
python3 production/tools/video_pacing.py film.mp4
python3 production/tools/audio_report.py --for film film.mp4
python3 production/tools/manifest.py
python3 production/tools/check_skills.py
```

## Eyes
A contact sheet, one picture a second: `ffmpeg -i film.mp4 -vf "fps=1,scale=480:-1,tile=6x11" -frames:v 1 sheet.png`. Then the frame of every cue at full size.

| Look for | Because |
|---|---|
| The subject is the brightest thing | The drums were highlighted by a frame round a black slat |
| Labels cover nothing | "No more drums" hid the vocals |
| Numbers and rules match the facts file | The old film showed a hand of cards that players with split songs never see |
| Title, artist, cover only after the reveal | That is the game |
| No real names, codes, addresses | The repository and the film are public |
| Captions equal the voice | |

## Ears
Nobody here can hear. List for the owner, with seconds: every punchline, each place where the song changes, each cut between recordings, hard words, quiet lines under music.

## Report
Fill `production/quality-reports/report.template.md`. Three groups: **fixed** (with proof), **needs the owner's ear or taste**, **blocks publishing**. Fix by yourself what has one right answer: levels, peaks, a missing letter, a frame at a cut. Anything about taste is a question.

**In:** a finished file. **Out:** the report. A film with something in the last group is not shown as finished.

## Example
"0:46 stutters: 24 of 60 pictures repeat (measured). Recorded again, now 0."

**If it goes wrong:** a check cannot run: write "not checked" and why. **Cost:** none.
