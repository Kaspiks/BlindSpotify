---
name: voice-design
description: "Chooses or designs original voices for BlindJam hosts and characters and keeps the voice library. Use to audition voices, compare candidates, design a new voice or add one for a language."
---

# Voice design

## Judge every candidate from 1 to 5
Recognised after one word · expressive · clear through a TV speaker with music under it · funny when quiet · range from whisper to shout · same person in every line · still pleasant after two hours · fits the character. Anything under 3 for *clear* or *pleasant* is out, whatever the total.

## Work
1. Look at the account's voices first (`list_voices`, or `GET /v1/voices`). Existing voices cost nothing to keep.
2. Pick three that contrast: not three warm men.
3. Same audition text for all, with a rule, a whisper, a joke and a laugh.
4. Put them **under music** before judging. A voice that wins alone often drowns.
5. The owner picks. Copy the winner's `voice_id` to the top of the profile and set `"status": "approved"`.
6. Only if none fits, design one: age, texture, accent, pace, attitude, microphone distance. Three previews, one kept.

**In:** character and language. **Out:** `production/config/voice-profiles/<id>.json` with voice, model, settings, why, and the scores.

## Example design prompt
"A woman around forty with a slightly husky, close voice and a neutral European accent. Dry, quick, amused, as if keeping a secret at a party. Studio quality, no echo."

## Check
- Never describe a real person, actor or existing host. "Like …" is a no.
- Library voices: check that the licence allows commercial use.
- Test the hard words: BlindJam, Timeline, six-letter codes, years.

**If it goes wrong:** a voice disappears from the library: the profile's second candidate steps in and approved recordings stay. **Cost:** about 230 credits a voice for the audition text.
