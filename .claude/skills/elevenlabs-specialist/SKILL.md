---
name: elevenlabs-specialist
description: "Makes speech, sound effects and music with ElevenLabs through the API or a connected MCP server, with price check, cache, retries and a spending limit. Use for any ElevenLabs request, model choice, credit question or API error."
---

# ElevenLabs specialist

Follow the shared [rules on money and keys](../party-game-master/references/working-rules.md). The official skills [text-to-speech](../text-to-speech/SKILL.md), [sound-effects](../sound-effects/SKILL.md), [music](../music/SKILL.md) and [speech-to-text](../speech-to-text/SKILL.md) hold the exact parameters: read the one you need before choosing a model, because models change.

## Which way in
1. **A connected MCP server with ElevenLabs tools.** On the owner's setup that is Riga Weekend: `voice_budget`, `list_voices`, `speak`, `make_sound_effect`, `make_music`. Making sound there needs the Riga Weekend system running. Resume it only when the owner asks, and suspend it again after.
2. **The API** with `production/tools/eleven.py` and `ELEVENLABS_API_KEY`.
Check which exists. Never say a tool is there without having seen it.

## Which tool for which job
| Need | Use |
|---|---|
| Host or character line | Speech, `eleven_v4`, tags in the text: `[whispers]`, `[sarcastic]`, `[laughs softly]` |
| Placeholder while timing a film | `eleven_flash_v2_5`, half the price |
| A line that must match a performance | [voice changer](https://elevenlabs.io/docs/capabilities/voice-changer): a person acts it, the voice stays ours |
| Two characters talking | Text to dialogue |
| Effect up to 30 s | Sound effects, always with a length |
| Music | Music, instrumental, length decided first: the dearest of all |
| Captions from a finished recording | Speech to text. Speech made here already has letter timings |
| Dirty recording | Voice isolator |
| Another language | Write it anew ([localization](../localization/SKILL.md)); dubbing only for live action |

## Work
1. List jobs in a file like `production/scripts/audition.json`.
2. `python3 production/tools/eleven.py jobs.json` shows what is new and the price. Nothing is made.
3. Give the owner the number. After a yes: the same with `--spend <number>`.
4. Measure with `production/tools/audio_report.py`, let a person listen, enter the file in the manifest.

**In:** a jobs file. **Out:** files in `production/.audio-cache`, letter timings beside them, a line per purchase in the ledger.

## Example
`{"id": "host-hook-01", "kind": "speech", "profile": "host", "text": "This is a song. [whispers] I'm not allowed to say."}`

## Check
- Same words and settings come from the cache. A second take on purpose needs `"take": 2`.
- Style and speed do nothing on `eleven_v4`. Direct with tags and punctuation.
- One changed word means one new line, never the whole script.

**If it goes wrong:** 401 stop, the key; 402 stop, credits; 429 the tool waits by itself; lost connection: look at the usage before paying again. **Cost:** speech about 1 credit a letter, effects 40 a second, music about 3,000 a piece on this account.
