#!/usr/bin/env python3
"""Cut the generated walk sheets (walk-sheets/<name>.png: 8 frames, 4 x 2) into <name>.gif for build.py / build_props.py.
Every frame is put on one ground line and lined up by the head, so only the limbs move. Prints the stride of side views.
Usage: walksheet.py [name ...]   (walk_guide.py draws the pose guides the sheets were generated from)"""
import os, subprocess, sys, glob, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "walk-sheets")
# 1/100 s a frame. Together with the walking speeds in main.js this keeps the planted foot still on the floor:
# speed (sprite px per ms) = travel of the planted foot per frame (people 3.4 sprite px) / frame time. Change one and the other has to follow.
DELAY = {"dino": 8, "mammoth": 7, "baby": 8, "tortoise": 8}
def run(*a): return subprocess.run(a, check=True, capture_output=True).stdout

def rows(f):
    """Alpha of a frame as (w, h, bytes)."""
    w, h = map(int, run("magick", f, "-format", "%w %h", "info:").split())
    return w, h, run("magick", f, "-alpha", "extract", "-depth", "8", "gray:-")

def clean(a, w, h):
    """Keep only the biggest connected blob and anything at least 2 % of its size (drops specks and stray marks)."""
    seen = bytearray(w * h); blobs = []
    for s in range(w * h):
        if a[s] < 128 or seen[s]: continue
        seen[s] = 1; st = [s]; blob = []
        while st:
            p = st.pop(); blob.append(p); x = p % w
            for q in (p - 1 if x else -1, p + 1 if x < w - 1 else -1, p - w, p + w):
                if 0 <= q < w * h and not seen[q] and a[q] >= 128: seen[q] = 1; st.append(q)
        blobs.append(blob)
    top = max(map(len, blobs)); m = bytearray(w * h)
    for b in blobs:
        if len(b) >= top * 0.02:
            for p in b: m[p] = 255
    return m

def cut(name):
    src = os.path.join(SRC, name + ".png")
    W, H = map(int, run("magick", src, "-format", "%w %h", "info:").split()); cw, ch = W // 4, H // 2
    fs = []
    with tempfile.TemporaryDirectory() as tmp:
        for k in range(8):
            f = os.path.join(tmp, f"c{k}.png")
            run("magick", src, "-crop", f"{cw}x{ch}+{k%4*cw}+{k//4*ch}", "+repage", "-channel", "A", "-threshold", "93%", "+channel", f)
            if name == "sef-walk": recolour(f)   # its far leg came out in the guide's blue
            if name.startswith(("kaya", "patron-walkdown")): peel(f)          # some of his sheets came with a pale haze behind him
            w, h, a = rows(f); m = clean(a, w, h)
            mask = os.path.join(tmp, "m.gray"); open(mask, "wb").write(m)
            run("magick", f, "(", "-size", f"{w}x{h}", "-depth", "8", "gray:" + mask, ")", "-alpha", "off", "-compose", "copyopacity", "-composite", f)
            ys = [i // w for i in range(0, w * h) if m[i]]; y0, y1 = ys[0], ys[-1]
            # head: mean x over the top 30 % of the figure
            band = range(y0 * w, (y0 + int((y1 - y0) * .30)) * w); xs = [i % w for i in band if m[i]]
            fs.append((f, sum(xs) / len(xs), y0, y1, m, w, h))
        order = range(8)
        if name.endswith("walkup"): order = list(reversed(order))   # away from us a foot swings up the picture, not down
        args = ["magick", "-dispose", "previous", "-delay", str(DELAY.get(name.split("-")[0], 8)), "-loop", "0"]
        cx, gy = cw // 2 + 150, ch - 30   # 150 px spare on each side: a tail or load reaches far from the head
        for k in order:
            f, hx, y0, y1, *_ = fs[k]
            run("magick", "-size", f"{cw+300}x{ch}", "xc:none", f, "-geometry", f"{round(cx-hx):+d}{gy-y1:+d}", "-composite", f)
            args.append(f)
        run(*args, os.path.join(HERE, name + ".gif"))
        # stride: how far the planted foot travels back per frame, from the lowest rows
        tall = max(y1 - y0 for _, _, y0, y1, *_ in fs)
        print(name, "height", tall, "foot rows:", [(round(min(i % w for i in range((y1-12)*w, y1*w) if m[i]) - hx), round(max(i % w for i in range((y1-12)*w, y1*w) if m[i]) - hx)) for _, hx, _, y1, m, w, h in fs] if name.endswith(("-walk", "-carry", "-drag", "-tablet")) else "")

def peel(f):
    """Remove pale pixels reachable from the empty background (the dark outline stops it)."""
    w, h = map(int, run("magick", f, "-format", "%w %h", "info:").split())
    d = bytearray(run("magick", f, "-depth", "8", "rgba:-")); n = w * h
    st = [i for i in range(n) if d[i*4+3] < 128]; seen = bytearray(n)
    for i in st: seen[i] = 1
    while st:
        p = st.pop(); x = p % w
        for q in (p - 1 if x else -1, p + 1 if x < w - 1 else -1, p - w, p + w):
            if 0 <= q < n and not seen[q]:
                r, g, b = d[q*4:q*4+3]
                if min(r, g, b) > 90 and max(r, g, b) - min(r, g, b) < 45: seen[q] = 1; d[q*4+3] = 0; st.append(q)
    p = f + ".rgba"; open(p, "wb").write(d)
    run("magick", "-size", f"{w}x{h}", "-depth", "8", "rgba:" + p, f); os.remove(p)

def recolour(f):
    """Guide blue -> skin, keeping light and shade."""
    w, h = map(int, run("magick", f, "-format", "%w %h", "info:").split())
    d = bytearray(run("magick", f, "-depth", "8", "rgba:-"))
    for i in range(0, len(d), 4):
        r, g, b = d[i:i+3]
        if b > r + 18 and b > g + 10 and i // 4 // w > h * .6:
            t = min(1, b / 165); d[i:i+3] = bytes((int(222 * t), int(140 * t ** 1.15), int(98 * t ** 1.25)))
    p = f + ".rgba"; open(p, "wb").write(d)
    run("magick", "-size", f"{w}x{h}", "-depth", "8", "rgba:" + p, f); os.remove(p)

for n in sys.argv[1:] or sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(SRC, "*.png"))): cut(n)
