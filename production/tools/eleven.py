#!/usr/bin/env python3
"""Speech, sound effects and music from ElevenLabs, without paying twice.

    eleven.py jobs.json                 shows what is new and what it costs; makes nothing
    eleven.py jobs.json --spend 800     makes it, if the whole list costs at most 800 credits

jobs.json: [{"id": "host-hook-01", "kind": "speech", "text": "…", "voice_id": "…"},
            {"id": "sfx-card-01", "kind": "effect", "text": "…", "seconds": 0.8},
            {"id": "music-lobby", "kind": "music", "text": "…", "seconds": 30}]
Speech may use "profile": "host" in place of voice_id. The key is read from ELEVENLABS_API_KEY.
"""
import argparse, base64, hashlib, json, math, os, sys, time, urllib.error, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.elevenlabs.io"
SPEECH_RATE = {"eleven_v4": 1, "eleven_v3": 1, "eleven_multilingual_v2": 1, "eleven_v4_turbo": 0.5, "eleven_flash_v2_5": 0.5}
EFFECT_PER_SECOND = 40
# Not a published price: the average of what this account paid for a piece of music. Check the account after the first one.
MUSIC_PER_PIECE = 3000


def request_for(job, profiles=ROOT / "config/voice-profiles"):
    """(path, body) exactly as sent. The cache key comes from this, so any change makes a new take."""
    kind = job.get("kind")
    if not job.get("id") or not job.get("text"):
        raise ValueError("every job needs an id and a text")
    if kind == "speech":
        profile = {}
        if job.get("profile"):
            profile = json.loads((profiles / f"{job['profile']}.json").read_text())
        voice = job.get("voice_id") or profile.get("voice_id")
        if not voice:
            raise ValueError(f"{job['id']}: no voice chosen yet")
        body = {"text": job["text"], "model_id": job.get("model") or profile.get("model", "eleven_v4"),
                "voice_settings": job.get("settings") or profile.get("settings", {})}
        if job.get("take"):
            body["seed"] = int(job["take"])
        return f"/v1/text-to-speech/{voice}/with-timestamps?output_format=mp3_44100_192", body
    seconds = float(job.get("seconds") or 0)
    if kind == "effect":
        if not 0.5 <= seconds <= 30:
            raise ValueError(f"{job['id']}: an effect needs seconds from 0.5 to 30")
        return "/v1/sound-generation?output_format=mp3_44100_192", {
            "text": job["text"], "model_id": "eleven_text_to_sound_v3", "duration_seconds": seconds,
            "prompt_influence": job.get("influence", 0.6), "loop": bool(job.get("loop"))}
    if kind == "music":
        if not 3 <= seconds <= 180:
            raise ValueError(f"{job['id']}: music needs seconds from 3 to 180")
        return "/v1/music?output_format=mp3_44100_192", {
            "prompt": job["text"], "music_length_ms": int(seconds * 1000), "model_id": "music_v2_5"}
    raise ValueError(f"{job['id']}: kind must be speech, effect or music")


def price(job, body):
    if job["kind"] == "speech":
        return math.ceil(len(body["text"]) * SPEECH_RATE.get(body["model_id"], 1))
    if job["kind"] == "effect":
        return math.ceil(body["duration_seconds"] * EFFECT_PER_SECOND)
    return MUSIC_PER_PIECE


def cache_name(path, body):
    return hashlib.sha256(json.dumps([path, body], sort_keys=True).encode()).hexdigest()[:20]


def send(path, body, key, tries=5, sleep=time.sleep):
    for attempt in range(1, tries + 1):
        req = urllib.request.Request(API + path, json.dumps(body).encode(), {"xi-api-key": key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=180) as res:
                return res.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or attempt == tries:
                hint = {401: "the key is missing or wrong", 402: "the account has no credits left or the plan does not allow this"}.get(e.code, "the request was refused")
                raise SystemExit(f"ElevenLabs answered {e.code}: {hint}. Nothing after this was made; finished files are kept.")
        # A lost connection may still have been paid for, so it is not tried again by itself.
        except urllib.error.URLError as e:
            raise SystemExit(f"No connection to ElevenLabs ({e.reason}). Check the account's usage before trying again.")
        sleep(2 ** attempt)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("jobs", type=Path)
    p.add_argument("--spend", type=int, default=0, help="most credits this run may cost")
    p.add_argument("--cache", type=Path, default=ROOT / ".audio-cache")
    a = p.parse_args()
    plan, seen = [], {}
    for job in json.loads(a.jobs.read_text()):
        path, body = request_for(job)
        name = cache_name(path, body)
        new = not (a.cache / f"{name}.mp3").exists() and name not in seen
        seen[name] = True
        plan.append((job, path, body, name, price(job, body) if new else 0))
    total = sum(x[4] for x in plan)
    for job, _, _, name, cost in plan:
        print(f"{'new   ' if cost else 'cached'} {cost:>6}  {job['id']}  {name}")
    print(f"About {total} credits")
    if not total:
        return
    if not a.spend:
        return print("Nothing was made. Ask the owner, then run again with --spend.")
    if total > a.spend:
        sys.exit(f"That is more than the {a.spend} allowed. Nothing was made.")
    key = os.environ.get("ELEVENLABS_API_KEY") or sys.exit("ELEVENLABS_API_KEY is not set.")
    a.cache.mkdir(parents=True, exist_ok=True)
    ledger = ROOT / "audio-manifests/ledger.jsonl"
    for job, path, body, name, cost in plan:
        if not cost:
            continue
        data = send(path, body, key)
        if job["kind"] == "speech":
            answer = json.loads(data)
            (a.cache / f"{name}.json").write_text(json.dumps(answer.get("alignment")))
            data = base64.b64decode(answer["audio_base64"])
        (a.cache / f"{name}.mp3").write_bytes(data)
        with ledger.open("a") as f:
            f.write(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "id": job["id"], "kind": job["kind"], "file": f"{name}.mp3", "about": cost}) + "\n")
        print(f"made {job['id']}")


if __name__ == "__main__":
    try:
        main()
    except ValueError as e:
        sys.exit(str(e))
