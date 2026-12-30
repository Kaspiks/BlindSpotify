---
name: game-host-voice
description: "Directs the BlindJam host's performance: pauses, whispers, sarcasm, timing and tags for ElevenLabs. Use when a voiceover sounds boring, flat, robotic or like an advert, or before recording any host line."
---

# Game show host voice director

The part is in [the host](../party-game-master/references/host.md), the voice in `production/config/voice-profiles/host.json`. You direct how a line is played; [comedy-writing](../comedy-writing/SKILL.md) writes it.

## Direction
Every line gets four notes before it is recorded: **wants** (what the host is after), **turn** (the word where it changes), **level** (1 whisper to 5 loud) and **silence after** in seconds.

| Tool | Written as | Use |
|---|---|---|
| Beat | `...` or `[short pause]` | Before the word that turns the line |
| Close and secret | `[whispers]` | At most two in a minute |
| Dry | `[sarcastic]`, `[deadpan]` | Instructions with an edge |
| Trying not to laugh | `[laughs softly]` | After somebody loses, once |
| Weight on a word | One word in capitals | One a line |
| Speed | Short sentences | v4 has no speed setting |

Neighbouring lines never share a level. Suspense goes down in volume, not up. The best joke is said as if it were nothing.

## Other parts
Archetypes for guest characters: chaotic comedian, sarcastic presenter, overconfident announcer, deadpan narrator, friendly host, dramatic presenter, mischief maker, excited commentator. Each gets its own profile; one per film besides the host.

## Work
1. Write the four notes for each line in the script table.
2. Audition: the same 40 words with each candidate, `production/scripts/audition.json`. The owner chooses by ear.
3. Record scene by scene, two takes of punchlines only, one of everything else.
4. Trim breaths at the start, keep the ones before a punchline. Place by the silence notes, not by an even gap.
5. Save voice, model and settings in the profile and leave them alone.

**In:** a script. **Out:** the script with notes and tags, then approved takes.

## Example
Flat: "If a player answers incorrectly, others may steal."
Directed: `Get it wrong... [short pause] and your friends stop being your friends.` Wants: to enjoy it. Turn: "stop". Level 2. Silence after 0.5.

## Check
- Whole mix: loudness range at least 4 LU (`production/tools/audio_report.py --for film`). The first film had 2.5.
- At least three real silences of 0.4 s or more in a minute.
- The rule is understood with the joke cut out.

**If it goes wrong:** a tag read aloud: move it to the start of the sentence or drop it. Voice drifts: raise stability by 0.1. **Cost:** an audition of three voices is about 700 credits.
