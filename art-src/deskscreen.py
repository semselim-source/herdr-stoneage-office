#!/usr/bin/env python3
"""What the agents' monitors show (desk-ang-<a|b>-<code|alert|done|rest>.webp): overlays as big as the desk sprite, painted
only on the dark glass of the built desk, slanted with it. Drawn over the desk by deskAt() in main.js.
Run after build_props.py (desks), then apply_sizes.py, mirror_props.sh and stills.sh. Prints each screen's middle
(sprite px from the desk's left edge and from the floor), which main.js D2.screen needs for the glow after dark."""
import json, os, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(os.environ.get("STONEAGE_MOD") or os.path.join(os.path.expanduser(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")), "mods", "stoneage"), "assets")
def run(*a, **k): return subprocess.run(a, check=True, capture_output=True, **k).stdout
hexc = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
INK = [hexc(c) for c in ("#8fd0f5", "#f2b45a", "#8af0a8", "#d79af0", "#f2e7c9")]
LINES = [(1, 9), (3, 8), (3, 10), (1, 6), (2, 9)]        # code lines: indent, length
BANG = ["11", "11", "11", "11", "00", "11"]
TICK = ["0000000000", "0000000000", "0000000011", "0000000111", "1100001110", "1110011100", "0111111000", "0011110000", "0001100000"]  # (flat: the slant lifts its right side)

def glass(name):
    """The glass on the sprite's own grid (2 file px a point): {x: (top, bottom)}, the biggest dark patch."""
    p = os.path.join(OUT, name + ".png")
    w, h = (int(v) // 2 for v in run("magick", "identify", "-format", "%w %h", p).split())
    px = run("magick", p, "-filter", "point", "-resize", "50%", "-depth", "8", "rgba:-")
    dark = {(i % w, i // w) for i in range(w * h) if px[4 * i + 3] > 128 and max(px[4 * i:4 * i + 3]) < 62 and min(px[4 * i:4 * i + 3]) > 38}
    best = set()
    while dark:
        todo = [dark.pop()]; patch = set(todo)
        while todo:
            x, y = todo.pop()
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if q in dark: dark.remove(q); patch.add(q); todo.append(q)
        if len(patch) > len(best): best = patch
    cols = {}
    for x, y in best: a, b = cols.get(x, (y, y)); cols[x] = (min(a, y), max(b, y))
    # stray short columns at the sides (a dark frame point or two) would tilt the slant: leave them out
    mid = sorted(b - a for a, b in cols.values())[len(cols) // 2]
    return w, h, {x: c for x, c in cols.items() if c[1] - c[0] > mid * .7}

def frame(w, h, cols, paint):
    x0, x1 = min(cols), max(cols); buf = bytearray(w * h * 4)
    # the slant as one straight line, so rows stay parallel to the screen's edges
    top = lambda x: cols[x0][0] + (cols[x1][0] - cols[x0][0]) * (x - x0) / (x1 - x0)
    tall = sorted(b - a for a, b in cols.values())[len(cols) // 2] + 1
    for x, (a, b) in cols.items():
        for y in range(a, b + 1):
            c = paint(x - x0, y - round(top(x)), x1 - x0 + 1, tall)
            if c: i = 4 * (y * w + x); buf[i:i + 4] = bytes(c)
    return bytes(buf)

def code(t):
    def paint(u, v, W, H):
        k, r = divmod(v - 2, 3)
        if r or not 0 <= k < len(LINES): return None
        a, n = LINES[k]; n = max(2, n - (t * (k + 2) + k) % 6)
        return INK[k] if a * W / 14 <= u - 1 < (a + n) * W / 14 and u < W - 1 else None
    return paint
def sign(bits, ink, bg, scale=2):
    def paint(u, v, W, H):
        x, y = u - (W - len(bits[0]) * scale) // 2, v - (H - len(bits) * scale) // 2
        on = 0 <= x < len(bits[0]) * scale and 0 <= y < len(bits) * scale and bits[y // scale][x // scale] == "1"
        return hexc(ink) if on else hexc(bg)
    return paint
def rest(t):                                             # a moon drifting over a sleeping screen
    return lambda u, v, W, H: hexc("#7fb8f0") if 0 <= u - 1 - t * (W - 5) // 5 < 3 and 0 <= v - H // 2 < 3 else None

SHOWS = {"code": ([code(t) for t in range(6)], 260), "alert": ([sign(BANG, "#ff8a8a", "#5a2233"), sign(BANG, "#8a3a48", "#3a1a26")], 600),
         "done": ([sign(TICK, "#8af0a8", "#1f4a36", 1), sign(TICK, "#d0ffd8", "#1f4a36", 1)], 900), "rest": ([rest(t) for t in (0, 1, 2, 3, 4, 5, 4, 3, 2, 1)], 900)}
sizes = json.load(open(os.path.join(HERE, "sizes.json"))); live = set(sizes["LIVE"])
for d in ("desk-ang-a", "desk-ang-b"):
    w, h, cols = glass(d); xs = sorted(cols)
    my = sum(a + b for a, b in cols.values()) / 2 / len(cols)
    print(d, "screen middle", (xs[0] + xs[-1]) / 4, (h - my) / 2, "half", (xs[-1] - xs[0]) / 4)
    for show, (paints, ms) in SHOWS.items():
        for side in ("", "-l"):
            with tempfile.TemporaryDirectory() as tmp:
                fs = []
                for i, p in enumerate(paints):
                    f = os.path.join(tmp, f"{i}.png"); fs.append(f)
                    run("magick", "-size", f"{w}x{h}", "-depth", "8", "rgba:-", *(["-flop"] if side else []), "-filter", "point", "-resize", "200%", f, input=frame(w, h, cols, p))
                args = ["img2webp", "-loop", "0", "-lossless"]
                for f in fs: args += ["-d", str(ms), f]
                run(*args, "-o", os.path.join(OUT, f"{d}-{show}{side}.webp"))
            live.add(f"{d}-{show}{side}")
        sizes["SIZE"][f"{d}-{show}"] = sizes["SIZE"][d]
sizes["LIVE"] = sorted(live)
json.dump(sizes, open(os.path.join(HERE, "sizes.json"), "w"), indent=1)
