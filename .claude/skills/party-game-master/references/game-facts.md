# What BlindJam really does

Checked against the code on 30 December 2026. If the code and this file disagree, the code is right: fix this file first.
A script, caption, trailer or joke may only use what is here.

| Fact | Value | Where |
|---|---|---|
| Idea | A song plays, the blind hides it, people name it on their phones | `PRODUCT.md` |
| Ways to play | TV or laptop with phones, phones only, alone | `config/locales/player.en.yml` |
| Host | Signs in, picks a playlist, opens the room. Needs an account | `RoomsController` |
| Guests | Scan the code or type six characters, pick a name. No account | `Rooms::JoinActionsController` |
| Guess time | 45 s, or the listening time the host chose | `defaultRoomSettings` in `domain/types.ts` |
| Points | Title 2, artist 2, both 5. Exact year adds 5 | same |
| Steal | After a wrong answer, 20 s. First to tap Steal gets one guess. Title 1, artist 1, both 2 | same |
| Winner | Most points when the host ends the game. There is no fixed number of rounds | `maxRounds: 0` |
| Cards, song split into parts | "Tricks" with the tabs Stems, Solos, Boosts, Effects. Everybody may play one a round on a rival's turn; the guesser can only undo | `tv/cards.ts`, `controller/ActionCards.tsx` |
| Cards, other songs | A dealt hand of four: two tricks, two helps | `dealHand` |
| Drum break | The drums are out for 15 s | `DRUM_BREAK_MS` |
| Timeline | Put the song in order between your cards. First to 5, 7 or 10 cards | `tv/table.ts` |
| Name the year | Closest gets the card, at most 5 years off | same |
| Tokens | Start with 2, at most 5. Challenge 1, new song 1, buy a card 3 | same |

**There is no voting, no written joke answers, no elimination, no audience and no self-vote rule.** Skills that mention voting
mean the nearest real thing: a steal or a challenge.

What must never leak: title, artist, year or cover of a song before the blind opens. This also goes for sound file names,
captions and the host's jokes.

## Screens
- **TV:** everybody sees it, and it makes all the sound.
- **Phone:** one player's own controls. Silent; it may buzz.
- Slats from top to bottom: drums, vocals, bass, keys, guitar.

## Events in the code
Names in briefs such as `PLAYER_JOINED` do not exist here. These do:

| Brief | BlindJam | Sound now (`fx/sfx.ts`) |
|---|---|---|
| PLAYER_JOINED | player count rises in the lobby (`useMoments`) | `join` |
| GAME_STARTED | phase lobby to finding | `start` |
| ROUND_STARTED | `loading_track` to `main_guess_open` | none, the song starts |
| TIMER_WARNING | last seconds in `Hud.tsx` | `tick` |
| ANSWER_SUBMITTED, wrong | new wrong guess | `wrong` |
| VOTING_STARTED | does not exist; nearest: `steal_open` | `steal` |
| Card played | `plays.length` rises, 420 ms later | `card` |
| ANSWER_REVEALED | phase `resolved` | `reveal` |
| SCORE_UPDATED | 1300 ms into the reveal | `points` |
| Token won, card placed, card turned | card modes, `CardGame.tsx` | `coin`, `place`, `flip` |
| WINNER_REVEALED, GAME_COMPLETED | phase `finished` | `win` |
| PLAYER_LEFT, ALL_PLAYERS_READY, REMATCH_STARTED | no sound today | none |
