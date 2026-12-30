---
name: countdown-design
description: "Designs timers and tension in BlindJam: last seconds, steal clock, countdown sound, host remarks. Use when changing a clock, a tick sound, a deadline or a countdown in a film."
---

# Countdown and tension

The clock belongs to the TV (`phaseDeadlineAt`); phones get the time left, not a deadline, because their clocks differ. Sound and picture follow that clock, never one of their own.

| Time left | Picture | Sound | Host |
|---|---|---|---|
| Over 10 s | Segments empty | The song only | Silent |
| 10–6 s | Stage intensity 0.5 | `tick` softly | Silent |
| 5–1 s | Intensity 1, number lands each second | `tick`, half a tone up for the last 3 | Silent |
| 0 | Freeze 6 frames | Tick stops at once | At most one word |

Durations: guess 45 s or the listening time, steal 20 s, card answer 60 s, challenge 20 s.

## Work
1. Find the phase and its deadline in `app/javascript/live_room/tv/engine.ts`.
2. Tie each tick to the whole second it announces, once: remember the last second played.
3. Answered early: stop everything in the same frame.
4. In films show at most 3 s of a real countdown, and never fake the numbers.

**In:** phase and length. **Out:** a milestone table and the change.

## Example
A second TV tab opens: the old one says "This game moved" and stops ticking. Test it.

## Check
- Two ticks never overlap, also after the tab was hidden.
- Time is also written as a number; the warning is not only red.
- Reduced motion: no pulse, the number stays.
- The song stays louder than the tick: people still need to hear it.

**If it goes wrong:** ticks come in a burst after a pause: skip missed seconds. **Cost:** none, `tick` is made in code.
