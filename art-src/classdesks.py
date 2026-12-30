#!/usr/bin/env python3
"""The classroom under the machines (people of plain shells on them): one desk and one stool per machine, in its own
materials, and the seeing mirror on the desk. Sources: class/<tulpar|tengri|tamga>.png, class/stools.png (three in a row).
Writes t-class-<m>.png, t-classstool-<m>.png and t-class-<m>-on.webp: an overlay as big as the desk, painted only on
the mirror's glass (lines of runes running down it in the machine's colour). Then: apply_sizes.py, stills.sh"""
import json, os, subprocess, tempfile
from pixfix import finish, boss_palette
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.environ.get("STONEAGE_MOD") or os.path.join(os.path.expanduser(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")), "mods", "stoneage"), "assets")
DESK_W, STOOL_W = 29, 15
def run(*a, **k): return subprocess.run(a, check=True, capture_output=True, **k).stdout
hexc = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
# glass: dark edge, middle, bright heart; runes: two inks
LOOK = {"tulpar": (("#2c2a63", "#4a49a3", "#6c76d8"), ("#e9d8ff", "#ffb45e")),
        "tengri": (("#1d4f7a", "#2f86b8", "#69c3e6"), ("#fff3c4", "#ffd23e")),
        "tamga": (("#14524a", "#23826c", "#4fb98f"), ("#eafff0", "#ffc48a"))}
ROWS = [(0, 8), (1, 6)]   # rune lines: indent, length (two kinds, so the loop of 8 frames closes)
STEPS = 8

def points(png):
    w, h = (int(v) // 2 for v in run("magick", "identify", "-format", "%w %h", png).split())
    px = run("magick", png, "-filter", "point", "-resize", "50%", "-depth", "8", "rgba:-")
    return w, h, px

def glass(png):
    """The mirror's glass on the sprite's grid: {x: (top, bottom)}: the biggest patch of dark violet (outlines are dark brown)."""
    w, h, px = points(png)
    def dark(i):
        r, g, b, a = px[4 * i:4 * i + 4]
        return a > 128 and i // w < h * .62 and r + g + b < 270 and b >= r * .68 and b >= g - 8
    left = {(i % w, i // w) for i in range(w * h) if dark(i)}; best = set()
    while left:
        todo = [left.pop()]; patch = set(todo)
        while todo:
            x, y = todo.pop()
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in left: left.remove(q); patch.add(q); todo.append(q)
        if len(patch) > len(best): best = patch
    cols = {}
    for x, y in best: a, b = cols.get(x, (y, y)); cols[x] = (min(a, y), max(b, y))
    # a dark notch above or below the patch belongs to the glass too, all but its last point (the frame's outline)
    deep = lambda x, y: 0 <= y < h and px[4 * (y * w + x) + 3] > 128 and sum(px[4 * (y * w + x):4 * (y * w + x) + 3]) < 230
    for x, (a, b) in cols.items():
        while deep(x, a - 1) and deep(x, a - 2): a -= 1
        while deep(x, b + 1) and deep(x, b + 2): b += 1
        cols[x] = (a, b)
    return w, h, {x: c for x, c in cols.items() if c[1] - c[0] >= 4}

def frame(w, h, cols, look, t):
    (edge, mid, heart), inks = look; buf = bytearray(w * h * 4)
    xs = sorted(cols); cx = (xs[0] + xs[-1]) / 2; cy = sum(a + b for a, b in cols.values()) / 2 / len(cols)
    rx = (xs[-1] - xs[0]) / 2 + 1; ry = max(b - a for a, b in cols.values()) / 2 + 1
    slope = -0.5                                         # the glass leans back to the right like the desk's long side
    for x, (a, b) in cols.items():
        for y in range(a, b + 1):
            d = ((x - cx) / rx) ** 2 + ((y - cy - slope * (x - cx)) / ry) ** 2
            c = heart if d < .22 else mid if d < .7 else edge
            v = y + (x - xs[0]) // 2 + t          # rune lines climb one point a frame
            k, r = divmod(v, 4)
            ind, n = ROWS[k % 2]
            if r == 0 and d < .74:
                u = x - xs[0] - 2 - ind
                if 0 <= u < n and u != 2 + k % 2 * 2: c = inks[k % 2]
            i = 4 * (y * w + x); buf[i:i + 4] = bytes(hexc(c))
    return bytes(buf)

sizes = json.load(open(os.path.join(HERE, "sizes.json"))); live = set(sizes["LIVE"]); pal = boss_palette()
with tempfile.TemporaryDirectory() as tmp:
    for n, m in enumerate(LOOK):
        for name, src, cut, wide in ((f"t-class-{m}", f"class/{m}.png", [], DESK_W),
                                     (f"t-classstool-{m}", "class/stools.png", ["-crop", f"896x1520+{n * 896}+0", "+repage"], STOOL_W)):
            flat = os.path.join(tmp, "a.png")
            run("magick", os.path.join(HERE, src), *cut, "-channel", "A", "-threshold", "60%", "+channel", flat)
            box = run("magick", flat, "-format", "%@", "info:").decode(); bw, bh = map(int, box.split("+")[0].split("x"))
            tall = round(wide * bh / bw); out = os.path.join(OUT, name + ".png")
            finish(flat, out, wide, tall, crop=box, palette=pal); sizes["SIZE"][name] = [wide, tall]
        desk = os.path.join(OUT, f"t-class-{m}.png"); w, h, cols = glass(desk); xs = sorted(cols)
        print(m, sizes["SIZE"][f"t-class-{m}"], sizes["SIZE"][f"t-classstool-{m}"], "glass", xs[0], xs[-1], "middle", (xs[0] + xs[-1]) / 4,
              (h - sum(a + b for a, b in cols.values()) / 2 / len(cols)) / 2)
        fs = []
        for t in range(STEPS):
            f = os.path.join(tmp, f"{t}.png"); fs.append(f)
            run("magick", "-size", f"{w}x{h}", "-depth", "8", "rgba:-", "-filter", "point", "-resize", "200%", f, input=frame(w, h, cols, LOOK[m], t))
        on = f"t-class-{m}-on"
        run("magick", "-delay", "32", "-dispose", "previous", "-loop", "0", *fs, "-define", "webp:lossless=true", os.path.join(OUT, on + ".webp"))
        sizes["SIZE"][on] = sizes["SIZE"][f"t-class-{m}"]; live.add(on)
sizes["LIVE"] = sorted(live)
json.dump(sizes, open(os.path.join(HERE, "sizes.json"), "w"), indent=1)
