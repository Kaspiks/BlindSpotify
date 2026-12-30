---
name: gameplay-capture
description: "Records real BlindJam gameplay from TV and phones, frame by frame with made-up players, so films never stutter. Use for screenshots, screen recordings, gameplay clips or choppy footage."
---

# Gameplay capture

`production/film/capture/record.mjs` runs the real game in Playwright with a clock of its own (`production/film/capture/clock.js`). The page moves on by exactly one sixtieth of a second, a picture is taken, and so on. A slow computer takes longer; the film is never choppy. The slats move with the real sound of the parts.

## Work
1. A local game with the database filled: made-up players, playlists named like a real evening.
2. Write a scene like `production/film/capture/scenes/play-a-card.mjs`: `screens`, `setup` (as fast as it can), `script` (in film time).
3. `node production/film/capture/record.mjs <scene> --out production/film/.captures --check` records one second. Look at it.
4. Without `--check` for all of it. Without a graphics card count on about 1.2 s a picture, so 10 s of film take 12 minutes.
5. `python3 production/tools/video_pacing.py` on each file.

**In:** a scene file. **Out:** one video a screen and a JSON with the seconds of every cue and where the song started, for the mix.

## Example
In `script`: `cue("play")` right after the finger lets go; `await run(8)` lets the game go on for 8 s of film.

## Check
- The TV and the phones show the same moment.
- Names are Maya, Leo and Nora. Codes come from the local game.
- The answer is nowhere on screen before the reveal.
- The phone shows what players of *that kind of song* get: songs split into parts have Tricks, others a hand of cards.

**If it goes wrong:** "Waited too long": see `stuck.png` in the output folder. Everything looks flat: the 3D stage did not start; check `data-players="3d"`. The recorder refuses any address but the own computer, on purpose. **Cost:** time only.
