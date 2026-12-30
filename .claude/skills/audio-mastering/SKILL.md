---
name: audio-mastering
description: "Mixes and masters BlindJam audio with ffmpeg: levels, ducking, fades, limiting, clipping and silence checks. Use for film mixes, uneven loudness, buried voices or delivery files."
---

# Mixing and mastering

`production/tools/mix.py` mixes a cue sheet; `production/tools/audio_report.py` measures it.

| Bus | Where it sits | Notes |
|---|---|---|
| Voice | About −16 LUFS | High-pass 80 Hz, small cut at 300 Hz if boxy |
| Music, song | 9 to 12 dB under the voice, up to full when it is quiet | Steps back in 25 ms, returns in 350 ms |
| Effects | Peak 6 dB under the voice | The reveal and the steal may pass it |

| Target | Loudness | Peak |
|---|---|---|
| Film on the site | −15 ±2 LUFS, range at least 4 LU | −1 dBTP |
| Social media | −14 LUFS | −1 dBTP |
| Game effects | By ear against the song, −14 to −20 | −1 dBTP |

## Work
1. Keep originals at 48 kHz, 24 bit. Nothing is mixed from an MP3 if a better one exists.
2. Cue sheet like `production/scripts/cues.template.json`. Times come from the recording's JSON.
3. Mix, measure, then change **gain before compression**. Two passes of `loudnorm` only for the last 1 or 2 dB.
4. Leave the silences alone. Loudness tools love to fill them.
5. Listen on a phone, a laptop and a TV. You cannot: ask the owner.

**In:** cue sheet and files. **Out:** WAV master, AAC 192 kbit/s in the film, report.

## Example
Drums out in the film: end the `kick`, `snare`, `hats` and `drums` tracks at the cue with a 0.15 s fade. The other parts run on.

## Check
Every word understood at low volume. No click at a cut (5 ms fades). Peak under −1.

**If it goes wrong:** pumping: longer release. Clipping: turn the busiest bus down, do not limit harder. **Cost:** none.
