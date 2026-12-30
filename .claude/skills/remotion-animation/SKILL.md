---
name: remotion-animation
description: "Builds and renders BlindJam films in Remotion with React: camera moves, captions, highlights, phone and TV frames, transitions. Use for any animation code, a stuttering render or a film composition."
---

# Remotion animator

The project is `production/film`. Remotion's official skills are not in this repository because they carry no licence file; add them on your machine with `npx skills add remotion-dev/skills`. Remotion itself is free for organisations of up to three people; larger ones need a licence.

## No dropped pictures
1. Recordings come from the frame-by-frame recorder ([gameplay-capture](../gameplay-capture/SKILL.md)) at the film's own rate, 60. Never from a screen recorder.
2. Everything is a function of `useCurrentFrame()`. No CSS transitions, no `Date`, no `Math.random` without a seed, no `requestAnimationFrame`.
3. Use the video component that reads exact frames (`OffthreadVideo` or its successor in the current docs) and keep `playbackRate` at 1. Need more time? Record longer or cut away. Do not stretch.
4. After rendering: `python3 production/tools/video_pacing.py film.mp4`. Above 1 % is a failure.

## Movement
- Curves from `DESIGN.md`: out `cubic-bezier(0.16,1,0.3,1)`, shut `cubic-bezier(0.7,0,0.84,0)`.
- Titles slam from 1.4 to 1 in 14 frames. Anticipation 4 to 6 frames, overshoot once, at most 6 %.
- Squash and stretch belongs to characters and cards, not to panels or text.
- The camera arrives **before** the word it is about, then holds still for at least 0.8 s.
- Slats close and open only when the place changes.

## Highlight
The subject keeps full light and colour; the rest goes to about 35 % brightness, with the hole cut to its real, tilted shape. The label stands outside the subject and its neighbours. Never put a frame alone around something that has just gone dark.

## Work
Read the scene's JSON (cues and seconds) → compose with the shared parts → still pictures of three frames per scene → low-quality render → fix → final render in both shapes.

**In:** recordings, cue file, word timings. **Out:** `wide` 2560 x 1440 and `tall` 1080 x 1920, H.264, 60 a second, fast start.

## Check
Read every caption at phone size. Look at the frame before and after each cut.

**If it goes wrong:** a grey frame at a cut: preload the next recording. **Cost:** computer time only.
