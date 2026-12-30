---
name: game-sound-design
description: "Designs sound effects for BlindJam: interface, joining, timers, right and wrong, steals, reveals, cards, wins. Use to write effect prompts, replace or add a sound, or when effects feel cheap or tiring."
---

# Party game sound effects

The game already makes 13 sounds in code (`app/javascript/live_room/fx/sfx.ts`): no files, no loading, instantly in sync. **Keep that for the game** unless a file is clearly better. Films may layer made sounds over them.

## Family sound
A wooden slat knocking, a dull thump, moving air, a short brass stab. Nothing electronic, no coins from arcades, no cartoon boings. See [audio-identity](../audio-identity/SKILL.md).

## Prompt recipe
What makes the sound · material · length · attack · decay · pitch and its direction · loudness character · feeling · "one single sound, dry, close, no music, no voice, no background".

> One wooden window-blind slat snapping shut, hard oak, 0.4 seconds, instant attack, short dry decay, low-mid pitch falling slightly, confident and final, single sound, close microphone, no echo, no music.

| Moment | Seconds | Shape |
|---|---|---|
| Key press, tab, text | 0.5, trimmed to 0.08 | Tiny click, no pitch |
| Join, leave | 0.5 | Up for join, the same downwards for leave |
| Tick | 0.5, trimmed to 0.05 | Rises half a tone for the last three |
| Wrong | 0.6 | Falls, soft edge: a shrug, not a punishment |
| Steal | 1.0 | Clatter, then hit on 0.13 |
| Before the reveal | 0.45 | Silence. It is a sound too |
| Reveal | 1.6 | Hit, air opening upwards |
| Card | 0.6 | Whip through air, slap |
| Win | 2.5 | Brass, warm end |

## Work
1. Check the event exists and whether `sfx.ts` covers it.
2. Write the prompt. Price it. Make **one** and let a person listen.
3. Trim, fade 5 ms at both ends, measure with `production/tools/audio_report.py --for effect`.
4. For sounds heard over ten times an hour make three variations by pitch (−40, 0, +40 cents) with ffmpeg, not by paying again.
5. Enter in the manifest.

**In:** event and feeling. **Out:** WAV master, delivery file, manifest entry. More prompts: [prompts.md](references/prompts.md).

## Check
Play it 20 times in a row: annoying means shorter or duller. Play it under a loud song: it must not hide the song.

**If it goes wrong:** background noise in the result: raise influence to 0.8 and name only one object. **Cost:** 40 credits a second, at least 0.5 s.
