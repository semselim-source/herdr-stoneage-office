#!/usr/bin/env python3
"""Stone-age office: turn generated art (art-src/) into sprites (assets/) and sprite sizes (sizes.json).
Sizes are in sprite px; files are 4x (same convention as the office mod)."""
import json, os, subprocess, tempfile, glob
from pixfix import finish, palette_of

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.environ.get("STONEAGE_MOD") or os.path.join(os.path.expanduser(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")), "mods", "stoneage"), "assets")
SCALE = 4          # file px per sprite px
STAND = 50         # standing height of a person, sprite px
NAP = 44           # napping on the couch (sitting, head nodding)
SEATED = 46        # a person seated on the fur-cushion seat (3/4 side view), seat included
SEAT_RISE = 12     # CHAIR.rise in art.js: a seated person's anchor is this far above the floor

# Height in art px of each person in the art their other loops (drink, type, help, ...) were drawn at: sets those loops'
# scale. The walk sheets are drawn larger, so every walk loop is scaled to its own height below instead.
# (cast_cut.py brings every pose sheet to a standing figure of 600 art px)
ART_H = {"sef": 600, "kodcu": 600, "yerli": 600, "kaya": 600, "cakil": 600, "courier": 600, "patron": 600}
WALK_H = {"walk": 50, "walkup": 50, "walkdown": 50, "carry": 50, "drag": 49, "tablet": 50, "order": 50, "give": 50}
CENTRED = {"sef", "kodcu", "yerli", "kaya", "cakil", "patron"}   # cast_cut.py puts their feet in the middle of the frame: anchored there, not at the middle of the box
WALK_H_OWN = {}
STILL_H = {}           # the standing picture's height where it is not STAND + 2 (something carried above the head)

def run(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def frames(gif, tmp):
    """Coalesced frames with alpha cleaned (threshold, edge artifacts removed)."""
    pat = os.path.join(tmp, "f-%03d.png")
    run("magick", gif, "-coalesce", "-channel", "A", "-threshold", "50%", "+channel",
        "-shave", "4x4", "-bordercolor", "none", "-border", "4x4", pat)
    fs = sorted(glob.glob(os.path.join(tmp, "f-*.png")))
    delays = run("magick", gif, "-format", "%T\n", "info:").split()
    return fs, [max(60, int(d) * 10) for d in delays]

def union_bbox(fs):
    x0 = y0 = 10**9; x1 = y1 = 0
    for f in fs:
        g = run("magick", f, "-format", "%@", "info:")  # WxH+X+Y
        wh, x, y = g.split("+"); w, h = map(int, wh.split("x")); x, y = int(x), int(y)
        if w <= 1 or h <= 1: continue
        x0, y0, x1, y1 = min(x0, x), min(y0, y), max(x1, x + w), max(y1, y + h)
    return x0, y0, x1 - x0, y1 - y0

def anim(who, doing, factor, sits=False, mirror=False, src=None, px=None):
    gif = os.path.join(HERE, src or f"{who}-{doing}.gif")
    name = f"p-{who}-{doing}" + ("-l" if mirror else "")
    with tempfile.TemporaryDirectory() as tmp:
        fs, delays = frames(gif, tmp)
        x, y, w, h = union_bbox(fs)
        if px: factor = px * SCALE / h
        tw = max(1, round(w * factor / SCALE)); th = max(1, round(h * factor / SCALE))
        outs = []
        for i, f in enumerate(fs):
            o = os.path.join(tmp, f"o-{i:03d}.png")
            finish(f, o, tw, th, crop=f"{w}x{h}+{x}+{y}", mirror=mirror, palette=palette_of(who)); outs.append(o)
        args = ["img2webp", "-loop", "0", "-lossless"]
        for o, d in zip(outs, delays): args += ["-d", str(d), o]
        run(*args, "-o", os.path.join(OUT, name + ".webp"))
    dy, dx = -th + (SEAT_RISE if sits else 0), -(tw // 2)
    if who in CENTRED and not doing.startswith("walk"):
        mid = round((int(run("magick", gif + "[0]", "-format", "%w", "info:")) / 2 - x) * factor / SCALE)
        dx = mid - tw if mirror else -mid
    return name, [tw, th, dx, dy]

def still(src, name, width=None, height=None, empty=False):
    p = os.path.join(HERE, src)
    out = os.path.join(OUT, name + ".png")
    g = run("magick", p, "-channel", "A", "-threshold", "50%", "+channel", "-trim", "-format", "%w %h", "info:")
    w, h = map(int, g.split())
    if width: tw = width; th = round(h * width / w)
    else: th = height; tw = round(w * height / h)
    if empty:
        run("magick", "-size", f"{tw*SCALE}x{th*SCALE}", "xc:none", out)
    else:
        with tempfile.TemporaryDirectory() as tmp:
            t = os.path.join(tmp, "t.png")
            run("magick", p, "-channel", "A", "-threshold", "50%", "+channel", "-trim", "+repage", t)
            finish(t, out, tw, th, palette=palette_of(name[2:]))
    return name, [tw, th]

def main():
    os.makedirs(OUT, exist_ok=True)
    size, animd = {}, {}
    # ONLY=who,who builds just those characters
    only = set(filter(None, os.environ.get("ONLY", "").split(",")))
    for who in ("sef", "kodcu", "yerli", "kaya", "cakil", "courier", "patron"):
        if only and who not in only: continue
        if not os.path.exists(os.path.join(HERE, f"{who}-walk.gif")):
            print("skip (no walk yet):", who); continue
        factor = STAND * SCALE / ART_H[who]
        px = lambda doing: WALK_H_OWN.get((who, doing), WALK_H.get(doing))
        for doing in ("walk", "drink", "eat", "carry", "order", "give") if who != "courier" else ("walk", "carry", "drag", "tablet"):
            if not os.path.exists(os.path.join(HERE, f"{who}-{doing}.gif")): continue
            for m in (False, True):
                n, v = anim(who, doing, factor, mirror=m, px=px(doing)); animd[n] = v
        # 2.5D views: seated side-profile typing (mirrored for desks facing the other way), walking away / toward us.
        for doing in ("typeside",):
            src = os.path.join(HERE, f"{who}-{doing}.gif")
            if os.path.exists(src):
                # Seated on the stool: SEATED sprite px tall in all (shorter than standing).
                with tempfile.TemporaryDirectory() as tmp:
                    fs2, _ = frames(src, tmp)
                    _, _, _, hs = union_bbox(fs2)
                f2 = SEATED * SCALE / hs
                for m in (False, True):
                    n, v = anim(who, doing, f2, mirror=m); animd[n] = v
        for doing in ("walkup", "walkdown"):
            if os.path.exists(os.path.join(HERE, f"{who}-{doing}.gif")):
                n, v = anim(who, doing, factor, px=px(doing)); animd[n] = v
        for doing in ("help", "cheer", "unknown", "nap", "read", "call") if who != "courier" else ():
            if not os.path.exists(os.path.join(HERE, f"{who}-{doing}.gif")): continue
            f3 = factor
            if doing == "nap":
                # Napping is sitting: about as tall as someone seated at a desk, not as tall as standing.
                with tempfile.TemporaryDirectory() as tmp:
                    fs3, _ = frames(os.path.join(HERE, f"{who}-nap.gif"), tmp)
                    _, _, _, hn = union_bbox(fs3)
                f3 = NAP * SCALE / hn
            n, v = anim(who, doing, f3, sits=(doing in ("type",))); animd[n] = v
        n, v = still(f"{who}.png", f"p-{who}", height=STILL_H.get(who, STAND + 2)); size[n] = v
    old = json.load(open(os.path.join(HERE, "sizes.json")))
    for k in size: old["SIZE"][k] = size[k]
    for k in animd: old["ANIM"][k] = animd[k]
    json.dump(old, open(os.path.join(HERE, "sizes.json"), "w"), indent=1)
    print("characters built:", sorted({k.split("-")[1] for k in animd}))

main()
