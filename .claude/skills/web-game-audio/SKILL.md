---
name: web-game-audio
description: "Implements sound playback in the BlindJam web app with the existing Web Audio code: loading, volumes, ducking, overlaps, autoplay and mobile limits. Use for any code that plays, loads, mutes or mixes sound in the browser."
---

# Web game audio

## What is there
- `app/javascript/live_room/tv/tvAudio.ts`: the song and its parts, in time with each other, with cards.
- `app/javascript/live_room/tv/songDownload.ts`: whole songs arrive in steps.
- `app/javascript/live_room/fx/sfx.ts`: effects made in code. `app/javascript/live_room/fx/mute.ts`: the mute switch.
Plain Web Audio, no library. **Do not add Howler**: it would be a second sound system beside one that already does more.

## Rules
- Only the TV makes sound. Phones buzz. Ten phones beeping in a room is noise.
- A sound follows a **change of state**, not a message: messages arrive twice.
- Nothing plays from the state a screen opens with, only from what changes after.
- One host line at a time. Priority 5 interrupts, equal waits, lower is dropped. Lines older than 1.5 s are dropped.
- Never a host line during `main_guess_open`: people listen.
- Browsers wait for a click before sound. Skip what is late.
- Hidden page: no effects; the song goes on.

## Work
1. Look for the event in `app/javascript/live_room/tv/useMoments.ts`.
2. Sound under 0.5 s: `sfx.ts`. Speech or music: a file, fetched in the lobby, decoded once, kept.
3. New volume control: a gain node between the source and `master`. Song, effects and voice each get one; the mute switch stays last.
4. Voice over anything: lower the others with `setTargetAtTime`, 0.05 s down, 0.3 s up.
5. Tests in Vitest for the rules, then a real TV and an Android phone.

**In:** manifest entries. **Out:** code, tests, no new dependency.

## Example
`usePhaseChange(phase, (before, now) => { if (now === "steal") say("steal") })`

## Check
Reload in the middle of a round: silence, then the song. Two quick steals: one sound each. Memory: a song in ten parts is large already, so decode voices to mono.

**If it goes wrong:** a file does not load: the game goes on without it and logs once. **Cost:** none.
