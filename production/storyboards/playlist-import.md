# Storyboard: Bring your own songs

For people with an account. About 75 seconds, wide (laptop) and tall (phone), Callum (C) and Laura (L), one connected story.
Made-up songs and players, music that is ours (the BlindJam tune), so it may be public. Two sounds on the same picture: the tune for everybody, commercial songs for people who are signed in (never in git).

| # | Seconds | Picture | Voice |
|---|---|---|---|
| 1 | 0 to 10 | Drawn phone with a playlist: Share, Copy link | L: Bring your own songs! Find a playlist in Deezer. Press Share, copy the link. C: Any playlist? L: Any public one. |
| 2 | 10 to 21 | Playlists, Import a playlist, the form | L: In BlindJam, open Playlists and press Import. Paste the link. Pick a genre. Go! |
| 3 | 21 to 29 | The slats fill up, 24 songs land | C: And now we stare at it. L: Or leave. It carries on without you. C: I'll stare. |
| 4 | 29 to 42 | "3 songs have no year", Add years, typing, saved | C: Hey! This one has no year. L: Most turn up by themselves. If not, press Add years and type them in. C: Nineteen ninety... potato. L: Four digits. Or copy the list, let an AI fill it in, and paste the answer back. |
| 5 | 42 to 50 | Play together, Play alone, the TV game | L: Now play! Together, on the TV or on phones. Or alone. C: I'm brilliant alone. |
| 6 | 50 to 60 | Download cards, the real printed cards, a phone scans the back, the song page | L: Rather have cards? Download, print both sides, cut. Scan the back, guess, flip it for the answer. |
| 7 | 60 to 72 | Pattern cards in a row on a table, Scan cards, the list by year | L: Cards with a pattern keep the secret. Put them in order and take a photo of the table... C: ...and see that I was right! L: You weren't. |
| 8 | 72 to 75 | The blind falls, blindjam.com | L: Your songs. Your party. |

## Facts it depends on
- Deezer is for everybody with the normal role. Spotify import is only for those with that permission, so the film leaves it out.
- Only admins make cards. Others see "Download cards" once the cards exist and they may print them.
- Deezer's own screens are drawn, not copied. The words Share and Copy link come from the hint on the import page.

## Making it again
1. Recordings: `film/capture/scenes/import.mjs`, `alone.mjs`, `song-card.mjs` and `scan-table.mjs`; each says at its top what it needs. `record.mjs … --rehearse` checks a scene in a minute.
2. Pictures of the cards: from the PDF of a test playlist, as `card-info-N.png`, `card-marker-N.png` and `card-back.png` in `film/public`.
3. Sound: `film/sound/band.py` plays the tune with modelled instruments (`tune.mjs` renders the bare synthesizer of the home page), `film/sound/import-playlist.py` the cue sheet (`--songs` for the commercial version, `--voices` for the lines), `tools/mix.py` mixes it. With `--band` and `--beats` one recorded piece takes the place of the computed tune (funk: `2.14286,0.055,70.77`), `--lift` plays while the import runs, `--foley` swaps the game's effects for recorded ones; `HIT` says where in a recording the hit is.
4. Render `import-playlist` and `import-playlist-tall` once with `--muted` and add each sound with ffmpeg. Seconds and spoken lines are in `film/src/import-plan.json`.
