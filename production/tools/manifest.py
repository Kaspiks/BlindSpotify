#!/usr/bin/env python3
"""Checks an audio manifest against its files.  manifest.py [manifest.json]"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NEEDED = ("id", "event", "category", "seconds", "volume", "source", "group", "loop", "priority", "cooldown_ms", "approval")
CATEGORIES = {"neutral", "positive", "negative", "competitive", "suspenseful", "comedic", "celebratory", "navigational"}


def check(manifest, root=ROOT):
    found, ids = [], set()
    for a in manifest["assets"]:
        name = a.get("id", "?")
        found += [f"{name}: {key} is missing" for key in NEEDED if key not in a]
        if name in ids:
            found.append(f"{name}: used twice")
        ids.add(name)
        if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", name):
            found.append(f"{name}: ids are lower case words with dashes")
        if a.get("category") not in CATEGORIES:
            found.append(f"{name}: unknown category {a.get('category')}")
        if a.get("approval") not in ("draft", "approved", "rejected"):
            found.append(f"{name}: approval must be draft, approved or rejected")
        if a.get("source") == "file":
            if not a.get("file"):
                found.append(f"{name}: file is missing")
            elif not (root / a["file"]).is_file():
                found.append(f"{name}: {a['file']} does not exist")
            if not a.get("prompt") or not a.get("model"):
                found.append(f"{name}: say how it was made (prompt, model)")
    return found


if __name__ == "__main__":
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "production/audio-manifests/game.json"
    bad = check(json.loads(path.read_text()))
    print("\n".join(bad) or "The manifest is complete")
    sys.exit(bool(bad))
