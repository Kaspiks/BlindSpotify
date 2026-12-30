---
name: localization
description: "Adapts BlindJam narration, jokes, captions and films to other languages, Latvian first, with new jokes, voices and timing. Use for translating or dubbing tutorials, host lines or game text."
---

# Localization

The app is prepared for Latvian letters. Interface texts are in `config/locales`.

## Rules
- Rules are translated, **jokes are written anew**. Keep what the joke does, not what it says.
- Same words as the interface in that language. Interface first, then the film.
- The host stays dry and secretive. In Latvian it says "tu", not "jūs".
- Song titles and artists stay as they are.
- Latvian runs about 15 % longer: cut words, do not speed up.

## Work
1. Glossary: Steal, Tricks, blind, slat, Timeline, Name the year, points, code. The owner approves it.
2. Rewrite scene by scene in the script table with a column for what the joke does.
3. A voice of its own for the language: a new profile `host-lv` beside `production/config/voice-profiles/host.json`. Audition with a native speaker listening.
4. Record. Scene lengths follow the new recording; the recordings of the game are made again if the interface is translated.
5. A native speaker reads the captions while listening.

**In:** approved English film. **Out:** glossary, script, voice profile, captions, film.

## Example
"Your friends stop being your friends" depends on nothing English and may stay. "Hide the good songs" too. A pun would be replaced.

## Check
- Text fits every button at the longest translation.
- Years and codes are read aloud correctly.
- Nothing funny in one language is rude in the other.

**If it goes wrong:** no good voice: captions in the language over the English voice. **Cost:** as much speech as the English film, about 1,000 credits a take.
