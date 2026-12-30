---
name: audio-identity
description: "Keeps BlindJam's sound library in order: categories, shared character, naming, manifest, variations and approval. Use when adding, renaming, auditing or approving any sound."
---

# Audio identity and library

## One motif
Two notes a fifth up (the stab in `sfx.ts`: 1, 1.5, 2) mean something good; the same downwards, something lost. Every category bends that motif or the slat clatter.

| Category | Character | Today |
|---|---|---|
| neutral | wood, no pitch | `place`, `flip` |
| positive | fifth up | `correct`, `points`, `coin`, `join` |
| negative | falling, soft | `wrong` |
| competitive | clatter and stab | `steal`, `card` |
| suspenseful | air rising, then nothing | `tick`, start of `reveal` |
| comedic | a pause and one small wrong note | none yet |
| celebratory | brass and warm end | `win`, `reveal` |
| navigational | short air | `start` |

## The manifest
`production/audio-manifests/game.json` holds every sound. Fields: id, event, category, seconds, volume, source (`code` or `file`), file, prompt, model, group, loop, priority (1 low, 5 high), cooldown_ms, approval.
Names: `<kind>-<event>-<number>`, for example `sfx-steal-02`. Files: `assets/audio/<folder>/<id>.wav` for masters and `.mp3` for delivery.

## Work
1. Before making anything look for the event, then for the category: is there one to reuse?
2. Add as `draft`. A person listens. Then `approved` or `rejected` with the reason.
3. `python3 production/tools/manifest.py` after every change.

**In:** a sound or a request. **Out:** a manifest that passes.

## Example
`{"id": "sfx-leave-01", "event": "player leaves", "category": "negative", "seconds": 0.4, "volume": 0.3, "source": "file", "file": "assets/audio/gameplay/sfx-leave-01.mp3", "prompt": "…", "model": "eleven_text_to_sound_v3", "group": "leave", "loop": false, "priority": 2, "cooldown_ms": 1500, "approval": "draft"}`

## Check
Play a category in a row: do they belong together? Play good against bad with eyes shut: can anybody mix them up?

**If it goes wrong:** a file without an entry is not used and not deleted: ask. **Cost:** none.
