#!/usr/bin/env python3
"""Write sizes.json (SIZE, ANIM, LIVE) into ../sprites.js, replacing entries with the same name."""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
SPRITES = os.path.join(os.environ.get("STONEAGE_MOD") or os.path.join(os.path.expanduser(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")), "mods", "stoneage"), "sprites.js")
d = json.load(open(os.path.join(HERE, "sizes.json")))
s = open(SPRITES).read()

def merge(block, entries):
    global s
    for k in entries:
        s = re.sub(rf'\n  "{re.escape(k)}": \[[^\]]*\],', "", s)
    head = f"export const {block} = {{"
    i = s.index(head) + len(head)
    s = s[:i] + "".join(f'\n  "{k}": {json.dumps(v)},' for k, v in entries.items()) + s[i:]

merge("SIZE", d.get("SIZE", {}))
merge("ANIM", d.get("ANIM", {}))
m = re.search(r"export const LIVE = (\[[^\]]*\]);", s)
live = sorted(set(json.loads(m.group(1))) | set(d.get("LIVE", [])))
s = s[:m.start()] + f"export const LIVE = {json.dumps(live)};" + s[m.end():]
open(SPRITES, "w").write(s)
print("sprites.js updated:", len(d.get("SIZE", {})), "sizes,", len(d.get("ANIM", {})), "anims, LIVE", live)
