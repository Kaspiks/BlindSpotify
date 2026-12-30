# Plan: the public how-to-play film

Film 5 (testers' version), same story, 77 seconds, wide and tall, with music that may be public. Nothing here is made yet.

## Stays
- Every voice line: none of them names a song. All effects, both layouts, the texts in the picture, the scene "open-room".

## Songs
| Song | Replaces | Where | Must have |
|---|---|---|---|
| A | *Borderline* | 0:00 to 0:54 | Big party song with singing. A real drop: drums fall out and come back (0:46 to 0:53). A beat after a pause for the reveal |
| B | *AirplaneMode* | 0:54 to 1:09 | Heavy bass, few words. Sounds funny at 75 % speed |
| C | *Butterfly Effect* | 1:09 to 1:14 | Known by its first second. Never named: that is the last joke |

Made-up title, artist and cover for A. No prompt names a band, an artist or an existing song.

## Steps
1. Make song A. The owner listens. Only then B and C.
2. Split all three into parts with the song server.
3. Record again: idea, first-game, play-a-card, slow-down, next-game. The slats move to the song, so old pictures do not fit.
   Check which songs the small Timeline and Name the year pictures show, and record those again if needed.
4. New times in `src/plan.json` and new song seconds in `sound/how-to-play.py`. Maya's guess in `first-game.mjs` and `next-game.mjs`.
5. Mix, render wide and tall, check as for film 5. The owner watches both.
6. Prepare the site: files number 3, `FILM_VERSION`, `FILM_STEPS` and their texts (the step "ways" is gone), two covers.
   Aim: no bigger than the films there now (27 MB wide, 17 MB tall).
7. Publish only after a clear yes from the owner. The testers' film stays out of git.

## Open
- Does the ElevenLabs plan in use allow songs and voices in a public promotion? Check its terms before step 1.
