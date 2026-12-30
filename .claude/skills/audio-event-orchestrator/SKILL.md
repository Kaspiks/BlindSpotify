---
name: audio-event-orchestrator
description: "Maps BlindJam game events to approved sounds and host lines with priority, cooldown, device and variation rules. Use when connecting sounds to events or when sounds double, clash or come at the wrong time."
---

# Game event audio orchestrator

The names in the code are the names. The table that translates briefs is in [the facts](../party-game-master/references/game-facts.md).

## Fields of a mapping
event · sound or group · device (`tv`, or `phone` for a buzz) · delay_ms · priority 1–5 · cooldown_ms · interrupts · when (mode, first time only) · variation (`next` through a shuffled bag, never the same twice).

| Event | Sound | Priority | Cooldown | Host may speak |
|---|---|---|---|---|
| Player joins | `join` | 2 | 300 ms | Every third |
| Song starts | the song | 5 | — | No |
| Wrong | `wrong` | 3 | — | After 0.4 s, under 1.5 s |
| Steal opens | `steal` | 4 | — | No, the picture shouts |
| Card lands | `card`, after 420 ms | 3 | — | No |
| Reveal | `reveal`, has 450 ms of silence in it | 5 | — | After 1.6 s |
| Points | `points`, after 1300 ms | 3 | — | No |
| Finished | `win` | 5 | — | After 2 s |

## Work
1. Start from `production/config/event-audio.template.json`.
2. Follow each event to the state change that causes it. No state change, no sound.
3. Look for clashes: which two can happen within 300 ms? Decide who wins.
4. Give the table to [web-game-audio](../web-game-audio/SKILL.md) to build.

**In:** approved manifest entries. **Out:** the mapping and a list of clashes with decisions.

## Example
Last player joins and the host starts at once: `start` (4) wins over `join` (2).

## Check
- An approved sound for every mapping, a mapping for every approved sound.
- The answer cannot be guessed from which line plays.
- Muted: every sound has something to see as well.

**If it goes wrong:** double sounds: somebody listens to messages instead of state. **Cost:** none.
