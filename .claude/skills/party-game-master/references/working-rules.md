# Rules every production skill shares

**Money.** Making sound costs credits. Never make any without a clear yes from the owner for that amount. First run the tool without
`--spend` to see the price. Order: reuse, then the cache, then one short test, then the batch.
`production/tools/eleven.py` refuses to pay for more than the number given with `--spend` and writes each purchase to
`production/audio-manifests/ledger.jsonl`.

**Keys.** `ELEVENLABS_API_KEY` comes from the environment or a connected tool. Never in a file, a command, a log or a chat.

**Approved means finished.** An asset with `"approval": "approved"` in the manifest is not made again. A changed line gets a new id.

**Rights.** The public film and the game may only use music that is ours or licensed. Films with a commercial song go to
`private/films` and the untracked `production/film/.captures`, never to git (the repository is public). Voices: the account's own
or designed from scratch. Never ask for the voice, the jokes or the sounds of a real person or another game.

**Honesty.** Nobody here can listen. Report measurements as measurements and ask a person to listen before calling a sound good.
Made-up players only: Maya, Leo, Nora.

**When something fails**

| Problem | Do |
|---|---|
| 401 | Stop. Say the key is missing or wrong. Do not ask for it in the chat |
| 402 or quota | Stop. Say what is left and what the rest costs |
| 429 or 5xx | The tool waits and tries again four times, then stops. The cache keeps what is done |
| Service down | Captions carry the film; the game keeps its built-in sounds from `sfx.ts` |
| A picture or sound differs from the game | The game is right. Record again |

**Taste.** `DESIGN.md` and `PRODUCT.md` win over any skill. No purple neon, glass, emoji or arcade decoration.
