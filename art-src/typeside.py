#!/usr/bin/env python3
"""Seated typing in full side view (p-<who>-typeside.webp and its mirror -l): one drawn pose per person (typing/<who>.png, facing
right, hands out over an unseen keyboard), the two forearms then hinge at the elbow on the sprite's own pixel grid, so they
strike the keys in turns while everything else keeps still. Between bursts the head nods to the screen.
Writes the ANIM entries into sizes.json; run apply_sizes.py and stills.sh afterwards."""
import json, os, subprocess, sys, tempfile
from pixfix import finish, palette_of
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.environ.get("STONEAGE_MOD") or os.path.join(os.path.expanduser(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")), "mods", "stoneage"), "assets")
TALL = 46                                                   # sprite px, seat included
# Grid points (half a sprite px) measured from the zone's corner: the 34 columns at the hands' end, 44 rows down.
# near: hinge column, last column, lowest row, then (from column, top row) steps of the near arm's upper edge;
# far: first column of the far arm that moves, its lowest row. neck: the row (from the sprite's top) the head ends at.
ARMS = {
    # (measured on the 2026-12-30 cast: v = 0 is the top row of the far arm, so most zones start a few rows up)
    "sef": dict(near=(8, 28, 13, [(0, 6)]), far=(10, 5), neck=42),
    "kodcu": dict(near=(8, 28, 12, [(0, 7)]), far=(10, 6), neck=36, up=4),
    "yerli": dict(near=(12, 29, 13, [(0, 8)]), far=(12, 7), neck=38),
    "kaya": dict(near=(6, 28, 12, [(0, 6)]), far=(8, 5), neck=37, up=5),
    "cakil": dict(near=(6, 28, 13, [(0, 6)]), far=(10, 5), neck=31, up=5),
    "patron": dict(near=(4, 26, 13, [(0, 6)]), far=(12, 5), neck=26, up=5),
}
# (near hand up, far hand up, head down, ms): two bursts of keys, then a look at the screen
FRAMES = [(0, 3, 0, 90), (2, 1, 0, 80), (3, 0, 0, 90), (1, 2, 0, 80), (0, 3, 0, 90), (3, 0, 0, 100), (1, 1, 0, 70), (0, 2, 1, 110), (2, 0, 1, 90),
          (0, 3, 1, 90), (3, 0, 1, 100), (0, 2, 1, 90), (2, 0, 1, 90), (0, 0, 0, 420)]
def run(*a, **k): return subprocess.run(a, check=True, capture_output=True, **k).stdout

def build(who, cfg, sizes):
    with tempfile.TemporaryDirectory() as tmp:
        src = os.path.join(tmp, "c.png"); g = os.path.join(tmp, "g.png")
        run("magick", os.path.join(HERE, "typing", who + ".png"), "-channel", "A", "-threshold", "60%", "+channel", src)
        box = run("magick", src, "-alpha", "extract", "-morphology", "open", "square:3", "-trim", "-format", "%wx%h%O", "info:").decode()
        bw, bh = map(int, box.split("+")[0].split("x")); tw = round(bw * TALL / bh)
        finish(src, g, tw, TALL, crop=box, palette=palette_of(who))
        W, H = tw * 2, TALL * 2
        raw = run("magick", g, "-filter", "point", "-resize", "50%", "-depth", "8", "rgba:-")
        px = {(i % W, i // W): raw[4 * i:4 * i + 4] for i in range(W * H) if raw[4 * i + 3] > 127}
        zx, zy = W - 34, 44 - cfg.get("up", 0)
        x0, x1, low, steps = cfg["near"]; fx0, flow = cfg["far"]
        def part(x, y):
            u, v = x - zx, y - zy
            if x0 <= u <= x1 and [t for c, t in steps if c <= u][-1] <= v <= low: return "near"
            if u >= fx0 and 0 <= v and (v <= flow or u > x1): return "far"
            return "body"
        parts = {"body": {}, "near": {}, "far": {}}
        for (x, y), c in px.items():
            parts[part(x, y) if y < zy + 18 else "body"][x, y] = c
        out = []
        for k, (up_n, up_f, nod, ms) in enumerate(FRAMES):
            img = {}
            for (x, y), c in parts["body"].items():             # the head: everything over the neck row, one point down
                if nod and y < cfg["neck"]: continue
                img[x, y] = c
            if nod:
                for (x, y), c in parts["body"].items():
                    if y < cfg["neck"]: img[x, y + nod] = c
            for name, up, a, b in (("far", up_f, fx0, 30), ("near", up_n, x0, x0 + (x1 - x0) * .7)):
                for (x, y), c in parts[name].items():
                    lift = round(up * min(1, max(0, (x - zx - a) / (b - a))))
                    img[x, y - lift] = c
            buf = bytearray(W * H * 4)
            for (x, y), c in img.items(): buf[4 * (y * W + x):4 * (y * W + x) + 4] = c
            f = os.path.join(tmp, f"{k}.raw"); open(f, "wb").write(buf); out.append((f, ms))
        for side in ("", "-l"):
            args = ["img2webp", "-loop", "0", "-lossless"]
            for f, ms in out:
                p = f + side + ".png"
                run("magick", "-size", f"{W}x{H}", "-depth", "8", "rgba:" + f, *(["-flop"] if side else []), "-filter", "point", "-resize", "200%", p)
                args += ["-d", str(ms), p]
            run(*args, "-o", os.path.join(OUT, f"p-{who}-typeside{side}.webp"))
            sizes["ANIM"][f"p-{who}-typeside{side}"] = [tw, TALL, -(tw // 2), -TALL]
        print(who, tw, TALL)

if __name__ == "__main__":
    p = os.path.join(HERE, "sizes.json"); sizes = json.load(open(p))
    for who, cfg in ARMS.items():
        if not sys.argv[1:] or who in sys.argv[1:]: build(who, cfg, sizes)
    json.dump(sizes, open(p, "w"), indent=1)
