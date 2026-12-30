---
name: comedy-writing
description: "Writes the host's and characters' lines for BlindJam: intros, joins, wrong guesses, steals, reveals, wins, idle and errors, with variations that do not repeat. Use for any funny or spoken game text."
---

# Comedy and game dialogue

Write for [the host](../party-game-master/references/host.md). Only events from [the facts](../party-game-master/references/game-facts.md): there is no voting, so no voting jokes.

## How a line is built
Setup is what just happened. Turn is the host's selfish view of it. Stop on the funny word. If the line explains itself, cut the second half.

| Event | Straight | Host |
|---|---|---|
| Join | Leo joined | "Leo's here. Hide the good songs." |
| Round | Leo's turn | "Leo. No pressure. Everyone's looking." |
| Wrong | Wrong answer | "No. But said beautifully." |
| Steal open | Steal now | "Anyone? Thieves?" |
| Steal lands | Leo stole it | "Stolen. In front of everybody." |
| Drum break | Drums muted | "Give those back." |
| Nobody knew | No points | "I would have told you. I couldn't." |
| Tie | Same score | "A tie. Nobody goes home happy." |
| Winner | Maya wins | "Maya wins! You may now be unbearable." |
| Waiting | Still in the lobby | "I can wait. I'm a blind." |
| Lost connection | Reconnecting | "Hang on, I lost you. Reconnecting." |

## Work
1. List the events and how often each happens in an hour.
2. More than 5 an hour: eight variations. 1 to 5: four. Rare: two.
3. Write twice as many, read them aloud, keep half.
4. Mark each `family` or `adult`, and what it needs to be true.
5. Save as `production/scripts/lines.template.json` shows.

**In:** events and mode. **Out:** a lines file: id, event, text, notes, mode, needs, cooldown.

## Check
- No line is repeated in a session until all of its group have played.
- At most 2.5 s, and never while people listen to the song.
- Errors say what happened first. The joke may be left out.
- Never a player's name in a recording, never their looks, age, accent, gender or taste. Never the answer.

**If it goes wrong:** a joke needs a second read: delete it. **Cost:** none until recorded; send the kept half only.
