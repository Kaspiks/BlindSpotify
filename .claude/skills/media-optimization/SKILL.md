---
name: media-optimization
description: "Shrinks and prepares films, sounds and covers for the BlindJam site: formats, sizes, streaming and caching. Use before publishing media, or when a page or film loads slowly."
---

# Media optimization

| What | Master | Delivery | At most |
|---|---|---|---|
| Wide film | 2560 x 1440, crf 12 | H.264 High, crf 20–22, 60 a second, AAC 160 | 26 MB a minute |
| Tall film | 1080 x 1920 | the same | 17 MB a minute |
| Cover | PNG | WebP, quality 80 | 150 kB |
| Effect | WAV 48 kHz | made in code, or MP3 96 mono | 15 kB |
| Host line | WAV | MP3 96 mono | 30 kB |
| Song part | FLAC | MP3 128, as the game does | — |

## Work
1. `ffmpeg -i master.mp4 -c:v libx264 -preset slow -crf 21 -g 60 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 160k out.mp4`
   A key frame every second lets the steps on the page jump exactly.
2. Compare a dark frame, a caption and a fast move with the master.
3. New films get the next number and `FILM_VERSION` changes (`docs/how-to-play.md`): browsers keep the old one for a year.
4. The page keeps `preload="none"` and shows the cover.
5. Covers go through the asset pipeline, films stay in `public/films` so that jumping works.

**In:** masters. **Out:** delivery files, sizes, what changed.

## Example
26.9 MB wide film for 77 s. The next one lasts 60 s: aim for 20 MB.

## Check
Throttle to 4G: first picture within 2 s. Ask for a part of the file: the server answers 206.
Never commit masters or recordings. GitHub refuses files over 100 MB.

**If it goes wrong:** banding in dark scenes: `-aq-mode 3` before a lower crf. **Cost:** none.
