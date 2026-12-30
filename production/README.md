# Media production

Films, voices, sounds and music for BlindJam. The knowledge is in 25 skills under `.claude/skills`; this folder holds what they work with.

## Use it
In Claude Code, inside this repository, describe the job in normal words, or call a skill by name:

| Say | What happens |
|---|---|
| `/party-game-master Make a 20 second trailer` | Plans it, picks the skills, stops before anything costs money |
| "The voice is boring" | Opens `game-host-voice` |
| `/media-qa Check film.mp4` | Measures it and writes a report |
| `/comedy-writing` and `/localization` Latvian lines for a tie | Two skills together |

For a whole production start with `party-game-master`. For one detail call that skill. Skills are found from their descriptions; each opens the others it needs through links.

## The skills
| Lead | Voice and words | Sound | Picture | Check and deliver |
|---|---|---|---|---|
| party-game-master, party-game-director, tutorial-director, game-trailer | game-host-voice, voice-design, comedy-writing, tutorial-scriptwriting, localization, elevenlabs-specialist | game-sound-design, audio-identity, game-music, audio-mastering, web-game-audio, audio-event-orchestrator, countdown-design | gameplay-capture, remotion-animation, multiplayer-storytelling, comedic-timing | media-qa, accessibility, playtesting, media-optimization |

Also here: four official ElevenLabs skills (text-to-speech, sound-effects, music, speech-to-text), copied from github.com/elevenlabs/skills under the MIT licence, unchanged.
Remotion's official skills have no licence file, so they are not copied into this public repository. On your computer: `npx skills add remotion-dev/skills`.

## Tools
| | |
|---|---|
| `python3 production/tools/eleven.py jobs.json` | Price of speech, effects, music. Makes them only with `--spend N` |
| `python3 production/tools/audio_report.py --for film FILE` | Loudness, dynamics, peaks, silence |
| `python3 production/tools/video_pacing.py FILE` | Dropped pictures |
| `python3 production/tools/mix.py cues.json out.wav` | Mix with music that steps back under the voice |
| `python3 production/tools/captions.py line.json --at 3.2` | Captions from the voice's own timing |
| `python3 production/tools/manifest.py`, `check_skills.py` | Are the lists and skills complete? |
| `node production/film/capture/record.mjs SCENE --out FOLDER` | Records the real game without dropping a picture |
| `python3 -m unittest discover -s production/tools/tests` | Tests of the tools |

They need ffmpeg, Python with numpy and PyYAML, Node 22 and Playwright.

## Not in git
`production/film/.captures`, `production/.audio-cache`, `production/private` and `private/films`: recordings, bought sound before approval and everything with a commercial song. This repository is public.

Current work: [PLAN.md](PLAN.md).
