#!/usr/bin/env python3
"""Checks every skill in .claude/skills: header, name, lengths, and that the files it points to exist."""
import re, sys
from pathlib import Path
import yaml

ROOT = Path(__file__).resolve().parents[2]
ALLOWED = {"name", "description", "license", "allowed-tools", "metadata", "compatibility"}
# Claude Code reads these too. They are fine in a skill that is only used there.
ALLOWED |= {"argument-hint", "user-invocable", "version"}


def check(folder):
    text = (folder / "SKILL.md").read_text()
    head = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if not head:
        return ["no header"]
    data, bad = yaml.safe_load(head[1]), []
    if extra := set(data) - ALLOWED:
        bad.append(f"unknown keys {sorted(extra)}")
    if data.get("name") != folder.name or not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", folder.name) or len(folder.name) > 64:
        bad.append("name must match the folder: lower case, dashes, at most 64 letters")
    about = str(data.get("description", ""))
    if not 0 < len(about) <= 1024 or re.search("[<>]", about):
        bad.append("description must have 1 to 1024 letters and no angle brackets")
    if len(text.splitlines()) > 500:
        bad.append("over 500 lines")
    for link in re.findall(r"\]\((?!https?:|#)([^)#]+)", text):
        if not (folder / link).exists():
            bad.append(f"broken link {link}")
    for path in re.findall(r"`((?:production|app|docs|config|private|\.claude)/[\w./-]+\.\w+)`", text):
        if not (ROOT / path).exists():
            bad.append(f"missing file {path}")
    return bad


if __name__ == "__main__":
    ours = sys.argv[1:]
    folders = [ROOT / ".claude/skills" / n for n in ours] or sorted(p.parent for p in (ROOT / ".claude/skills").glob("*/SKILL.md"))
    failed = 0
    for f in folders:
        if bad := check(f):
            failed += 1
            print(f"{f.name}: " + "; ".join(bad))
    print(f"{len(folders)} skills checked, {failed} with problems")
    sys.exit(bool(failed))
