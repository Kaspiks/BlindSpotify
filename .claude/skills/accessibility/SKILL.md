---
name: accessibility
description: "Makes BlindJam media and sounds understandable without hearing, with little sight, with reduced motion and for slow readers: captions, contrast, visual cues. Use for subtitles, captions or any accessibility check of a film or sound."
---

# Captions and accessibility

## Captions
- In the picture and word for word, lit up as spoken. At most 38 letters a line, two lines, 20 letters a second.
- At least 4.5 contrast on their own panel, never on the moving stage. 32 px or more in the tall film.
- Sounds that matter are written too: "(drums stop)". The first film never said so.
- They stay clear of the subject. In the tall film they sit above the lowest 15 %, where phones put their buttons.

## Everything else
| Sound | Seen as |
|---|---|
| Song playing | Slats move |
| Tick | Number and segments |
| Wrong | "Nope" |
| Card | Card and its name on the TV |

- At most three flashes a second. Reduced motion: still pictures and cuts in place of camera moves.
- The page has the steps as text, so the film is never the only explanation.
- Player controls: keyboard, focus, mute, visible time. No autoplay with sound.
- Colour never alone: a removed part is dark **and** struck out or named.

## Work
1. Timings from the recording: `python3 production/tools/captions.py line.json --at 12.4 --words`.
2. Burn in from the word list; also offer a `.vtt` file for the page.
3. Compare the captions with the voice, word by word.
4. Watch muted, then in grey, then at 200 % zoom.

**In:** film and timings. **Out:** captions, list of fixes.

## Example
Voice "...Rude. I love it." after the card: caption "(drums stop)" for 1.2 s, then "Rude. I love it."

## Check
The questions in [playtesting](../playtesting/SKILL.md) answered by somebody who watched muted.

**If it goes wrong:** too fast to read: shorten the line and record it again, do not shrink the text. **Cost:** none; timings come with the speech.
