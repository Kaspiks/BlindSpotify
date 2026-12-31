# The how-to-play film

77 seconds, two shapes: `public/films/how-to-play-wide-N.mp4` (2560 x 1440) and `how-to-play-tall-N.mp4` (1080 x 1920, for
phones), both 60 pictures a second. The captions are part of the picture, so they also show without sound and in full
screen. `app/views/shared/_film.html.slim` shows it on the front page and at
`/how-to-play`.

## Replacing it

1. Give the new files the next number and set `FILM_VERSION` in `app/helpers/how_to_play_helper.rb`. Browsers keep the old
   files for a year.
2. Set `FILM_STEPS` to the second each scene starts. The texts are in `config/locales/player.en.yml` under `home.film.steps`.
3. New covers go to `app/assets/images/how-to-play-wide.webp` and `how-to-play-tall.webp`.

The films are in `public`, not in the assets, because jumping to a step needs a server that can send part of a file.

## Music

Everybody can open the public films, so they only play the BlindJam tune (the one from `jam_demo_controller.js`), the
game's own sounds, and music and speech made for the film. A commercial song would need a licence.

Testers may get the same film with a real song. It goes to `private/films/how-to-play-wide-testers.mp4` and
`how-to-play-tall-testers.mp4`. Git ignores that folder. `HowToPlayController#film` sends it only to people with the
permission `demo.play`. Without those files testers see the public film.

With both files there, signed-in testers also see that film on the front page. It has its own steps (`TESTER_FILM_STEPS`)
and covers (`how-to-play-*-testers.webp`). To take it away, delete both files on the server, also inside the container.

The setting "Test film for everybody" (Admin, Settings; off from the start) shows that film to every visitor, signed in or
not. Only for a short test: a commercial song on a public page needs a licence.

## The film about importing

`/how-to-import` shows how to bring a playlist, add missing years and play, also with printed cards. 78 seconds, two shapes,
the same picture with two sounds:

- Visitors get `public/films/how-to-import-wide-N.mp4` and `how-to-import-tall-N.mp4`, with music made for it and nothing else (a funk band and lift music, from ElevenLabs).
- People who are signed in get `private/films/how-to-import-wide-members.mp4` and `how-to-import-tall-members.mp4`, with
  commercial songs. Git ignores them, so copy them to the server by hand. Without both files everybody gets the public film.

The number is `IMPORT_FILM_VERSION`, the steps are `IMPORT_FILM_STEPS`, their texts `playlists.film.steps`. How to make it
again is at the end of `production/storyboards/playlist-import.md`.

## How it was made

The game was recorded in a browser with made-up songs, artists and players (the TV in 4K). A small Remotion project shows
those recordings on a drawn TV and phone. One camera moves to the part the voice is talking about, a yellow frame marks it,
and a guess flies from the phone to the TV. The five slats close and open where the place changes. The voice, the music
under the menus and the sound of the slats come from ElevenLabs. The project and the recordings are not in this repository.

The next film is made inside this repository: `production/README.md` explains how, `production/PLAN.md` says how far it is.
