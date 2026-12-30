#!/usr/bin/env python3
"""Side walk of the four-legged ones, put together from parts (walk-parts/<name>.png: body without legs, hind leg, front
leg) instead of drawn frame by frame: the generated sheets never got all four legs right in every frame.
Each leg hangs behind the body from its hip. A planted foot travels back at a constant speed, flat on the floor; a lifted
one swings forward. Order: near hind, near front, far hind, far front, a quarter of a cycle apart.
Prints the walking speed (sprite px per ms) that keeps the planted feet still: main.js CAT_WALK, PET_WALK, TORTOISE_WALK."""
import math, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
N, MS, DUTY = 10, 60, 0.62     # frames, ms per frame, part of the cycle a foot is on the floor
# box = x, y, w, h in the parts sheet. hips: hip x as a share of the body's width. show: how far the body's lowest edge
# is above the floor. A: how far a foot goes before and behind its hip. px: sprite height (build_props.py PET).
RIG = {
    "dino": dict(body=(159, 257, 1037, 790), hind=(1331, 699, 208, 390), front=(1743, 719, 175, 370), hips=(.27, .60), show=185, A=125, lift=75, px=32, dark=.8, skin="#509681", far="#5DAB98"),
    "mammoth": dict(body=(107, 168, 1157, 947), hind=(1720, 611, 200, 496), front=(1720, 611, 200, 496), hips=(.30, .66), show=170, A=125, lift=75, px=28),
    "tortoise": dict(body=(72, 228, 1264, 869), hind=(1439, 726, 195, 374), front=(1771, 732, 194, 365), hips=(.31, .66), show=150, A=120, lift=65, px=17),
    "baby": dict(body=(207, 144, 781, 1041), hind=(1006, 841, 376, 344), front=(1582, 812, 281, 373), hips=(.22, .62), show=110, A=115, lift=55, px=18, dark=.86, grip=(.72, .3)),
}
def run(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def foot(p):
    """Phase -> (forward -1..1, lift 0..1)."""
    p %= 1
    if p < DUTY: return 1 - 2 * p / DUTY, 0
    q = (p - DUTY) / (1 - DUTY)
    return -1 + 2 * q * q * (3 - 2 * q), math.sin(math.pi * q)

def make(name):
    r = RIG[name]; src = os.path.join(HERE, "walk-parts", name + ".png"); M = 260
    bw, bh = r["body"][2:]; cw, ch = bw + 2 * M, bh + r["show"] + 60; floor = ch - 30
    with tempfile.TemporaryDirectory() as tmp:
        part = {}
        for k in ("body", "hind", "front"):
            x, y, w, h = r[k]; part[k] = os.path.join(tmp, k + ".png")
            run("magick", src, "-crop", f"{w}x{h}+{x}+{y}", "+repage", "-channel", "A", "-threshold", "80%", "+channel", part[k])
            part[k + "-far"] = os.path.join(tmp, k + "-far.png")
            run("magick", part[k], "-channel", "RGB", "-evaluate", "multiply", str(r.get("dark", .74)), "+channel",
                *(["-fuzz", "18%", "-fill", r["far"], "-opaque", r["skin"]] if "far" in r else []), part[k + "-far"])
        frames = []
        for i in range(N):
            t = i / N; f = os.path.join(tmp, f"f{i:02d}.png")
            cmd = ["magick", "-size", f"{cw}x{ch}", "xc:none"]
            for k, side, hip, ph, grip in (("front", "-far", 1, .25, 1), ("hind", "-far", 0, .5, 0), ("front", "", 1, .75, 1), ("hind", "", 0, 0, 0)):
                w, h = r[k][2:]; dx, up = foot(t + ph); far = side != ""
                # the part's own hip line (where its upper end is) sits on the hip
                cx = w * r.get("grip", (.5, .5))[grip]
                x0 = M + r["hips"][hip] * bw - cx + (34 if far else 0); y1 = floor - (16 if far else 0) - up * r["lift"]; y0 = floor - h
                s = dx * r["A"]
                cmd += ["(", part[k + side], "-virtual-pixel", "none", "-filter", "point", "-define", f"distort:viewport={cw}x{ch}+0+0",
                        "-distort", "Affine", f"0,0 {x0:.1f},{y0:.1f} {w},0 {x0+w:.1f},{y0:.1f} 0,{h} {x0+s:.1f},{y1:.1f}", "+repage", ")", "-composite"]
            bob = round(7 * math.cos(4 * math.pi * (t - .08)))
            cmd += [part["body"], "-geometry", f"+{M}+{floor - r['show'] - bh + bob}", "-composite", "-channel", "A", "-threshold", "50%", f]
            run(*cmd); frames.append(f)
        run("magick", "-dispose", "previous", "-delay", str(MS // 10), "-loop", "0", *frames, os.path.join(HERE, name + "-walk.gif"))
        tall = bh + r["show"] + 7
        print(name, "speed %.4f" % (2 * r["A"] / DUTY * r["px"] / tall / (N * MS)))

for n in sys.argv[1:] or RIG: make(n)
