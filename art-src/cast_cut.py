#!/usr/bin/env python3
"""Cut the cast's generated pose sheets (poses/<who>-1.png, poses/<who>-2.png: 4 x 2 figures) into <who>-<doing>.gif
for build.py. Works on what the generator gives: a transparent or a white background, figures not exactly in their cells.
Every figure is put on one ground line with the middle of its feet in the middle of the frame, so only arms and head move.

Sheet 1: drink, drink, eat, eat, help, help, cheer, cheer.   Sheet 2: unknown x4 (no signal), nap, nap, read, read.
Usage: cast_cut.py [who ...]     prints each figure's height: the standing one is ART_H in build.py."""
import os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = ("sef", "kodcu", "yerli", "kaya", "cakil", "patron", "courier")
# doing: (sheet, [(figure 1-8, 1/100 s)], seated)
POSES = {
    "drink": (1, [(1, 220), (2, 110)], False), "eat": (1, [(3, 90), (4, 28), (3, 14), (4, 28)], False),
    "help": (1, [(5, 32), (6, 32)], False), "cheer": (1, [(7, 28), (8, 28)], False),
    # no signal: looks at the shell, holds it up, shakes it, shrugs
    "unknown": (2, [(1, 150), (2, 170), (3, 32), (1, 28), (3, 32), (4, 210)], False),
    "nap": (2, [(5, 130), (6, 130)], True), "read": (2, [(7, 260), (8, 90)], False),
    # the boss's own sheet: gives an order, hands a tablet over, takes a call on his shell earpiece
    "order": (3, [(1, 45), (2, 70), (1, 35)], False), "give": (3, [(3, 60), (4, 160)], False),
    "call": (3, [(5, 190), (6, 60), (5, 40), (6, 80)], False),
}
ONLY_FOR = {"read": ("patron",)}
# Every sheet comes at its own scale: its plainly standing figure is brought to STAND art px, the rest of the sheet with it.
STAND, STANDING = 600, {1: 1, 2: 1, 3: 3}
# (who carries something taller than the head: how much taller the standing figure's box is than the body)
TALLER = {}

def run(*a): return subprocess.run(a, check=True, capture_output=True).stdout

def load(path):
    w, h = map(int, run("magick", path, "-format", "%w %h", "info:").split())
    return w, h, bytearray(run("magick", path, "-depth", "8", "rgba:-"))

def save(d, w, h, path):
    raw = path + ".rgba"; open(raw, "wb").write(d)
    run("magick", "-size", f"{w}x{h}", "-depth", "8", "rgba:" + raw, path); os.remove(raw)

def clear_background(d, w, h):
    """White paper -> transparent: everything pale that the outside reaches, then the big pure-white pockets
    (between an arm and the head). The figures' dark outline stops the first; teeth and eyes are far too small for the second."""
    n = w * h
    pale = lambda i: d[i*4+3] < 128 or (min(d[i*4], d[i*4+1], d[i*4+2]) > 232 and max(d[i*4], d[i*4+1], d[i*4+2]) - min(d[i*4], d[i*4+1], d[i*4+2]) < 14)
    seen = bytearray(n); st = []
    for x in range(w):
        for i in (x, (h - 1) * w + x):
            if pale(i) and not seen[i]: seen[i] = 1; st.append(i)
    for y in range(h):
        for i in (y * w, y * w + w - 1):
            if pale(i) and not seen[i]: seen[i] = 1; st.append(i)
    while st:
        p = st.pop(); d[p*4+3] = 0; x = p % w
        for q in (p - 1 if x else -1, p + 1 if x < w - 1 else -1, p - w, p + w):
            if 0 <= q < n and not seen[q] and pale(q): seen[q] = 1; st.append(q)
    white = lambda i: d[i*4+3] >= 128 and d[i*4] >= 247 and d[i*4+1] >= 247 and d[i*4+2] >= 247
    for s in range(n):
        if seen[s] or not white(s): continue
        seen[s] = 1; st = [s]; blob = []
        while st:
            p = st.pop(); blob.append(p); x = p % w
            for q in (p - 1 if x else -1, p + 1 if x < w - 1 else -1, p - w, p + w):
                if 0 <= q < n and not seen[q] and white(q): seen[q] = 1; st.append(q)
        if len(blob) > n // 3000:
            for p in blob: d[p*4+3] = 0
    for i in range(n):                                        # hard edge
        d[i*4+3] = 255 if d[i*4+3] >= 128 else 0

def figures(d, w, h):
    """The 8 figures as lists of pixels (with the small things that belong to them: steam, a shell held up), in reading order."""
    n = w * h; seen = bytearray(n); blobs = []
    for s in range(n):
        if seen[s] or not d[s*4+3]: continue
        seen[s] = 1; st = [s]; px = []
        while st:
            p = st.pop(); px.append(p); x = p % w
            for q in (p - 1 if x else -1, p + 1 if x < w - 1 else -1, p - w, p + w):
                if 0 <= q < n and not seen[q] and d[q*4+3]: seen[q] = 1; st.append(q)
        xs = [p % w for p in px]; ys = [p // w for p in px]
        blobs.append(dict(px=px, x0=min(xs), x1=max(xs), y0=min(ys), y1=max(ys)))
    blobs.sort(key=lambda b: -len(b["px"]))
    big, small = blobs[:8], [b for b in blobs[8:] if len(b["px"]) >= 40]
    if len(big) < 8: raise SystemExit(f"only {len(big)} figures found")
    for b in small:                                           # to the figure whose box (a little widened) it is nearest to
        cx, cy = (b["x0"] + b["x1"]) / 2, (b["y0"] + b["y1"]) / 2
        def gap(f):
            mx, my = (f["x1"] - f["x0"]) * .2, (f["y1"] - f["y0"]) * .2
            return max(f["x0"] - mx - cx, cx - f["x1"] - mx, 0) + max(f["y0"] - my - cy, cy - f["y1"] - my, 0)
        f = min(big, key=gap)
        if gap(f) == 0: f.setdefault("extra", []).append(b)
    big.sort(key=lambda b: (b["y0"] + b["y1"]) / 2)
    rows = [sorted(big[:4], key=lambda b: b["x0"]), sorted(big[4:], key=lambda b: b["x0"])]
    return rows[0] + rows[1]

def cut(who):
    out = {}
    with tempfile.TemporaryDirectory() as tmp:
        scale = {}
        for sheet in (1, 2, 3):
            src = os.path.join(HERE, "poses", f"{who}-{sheet}.png")
            if not os.path.exists(src): print("no sheet:", src); continue
            w, h, d = load(src); clear_background(d, w, h)
            for k, f in enumerate(figures(d, w, h), 1):
                parts = [f] + f.get("extra", [])
                x0, x1 = min(p["x0"] for p in parts), max(p["x1"] for p in parts)
                y0, y1 = min(p["y0"] for p in parts), max(p["y1"] for p in parts)
                cw, ch = x1 - x0 + 1, y1 - y0 + 1
                c = bytearray(cw * ch * 4)
                for p in parts:
                    for i in p["px"]:
                        j = ((i // w - y0) * cw + (i % w - x0)) * 4; c[j:j+4] = d[i*4:i*4+4]
                # the body alone decides the ground line and the middle: its lowest rows are the feet
                fy1 = f["y1"]; band = [i % w for i in f["px"] if i // w > fy1 - max(8, (f["y1"] - f["y0"]) // 12)]
                out[sheet, k] = dict(c=c, w=cw, h=ch, feet=(min(band) + max(band)) / 2 - x0, ground=fy1 - y0, tall=f["y1"] - f["y0"] + 1,
                                     mid=(f["x0"] + f["x1"]) / 2 - x0)
            scale[sheet] = STAND * TALLER.get(who, 1) / out[sheet, STANDING[sheet]]["tall"]
        if not out: return
        W = round(max(v["w"] * scale[s] for (s, _), v in out.items())) * 2 + 40; H = round(max(v["h"] * scale[s] for (s, _), v in out.items())) + 40
        for doing, (sheet, cells, seated) in POSES.items():
            if doing in ONLY_FOR and who not in ONLY_FOR[doing]: continue
            if (sheet, cells[0][0]) not in out: continue
            args = ["magick", "-dispose", "previous", "-loop", "0"]
            for i, (k, delay) in enumerate(cells):
                v = out[sheet, k]; f = os.path.join(tmp, f"{doing}-{i}.png"); save(v["c"], v["w"], v["h"], f)
                # seated: by the middle of the whole body (the legs point at us); standing: by the middle of the feet
                k2 = scale[sheet]; ax = (v["mid"] if seated else v["feet"]) * k2
                run("magick", "-size", f"{W}x{H}", "xc:none", "(", f, "-resize", f"{round(v['w'] * k2)}x{round(v['h'] * k2)}!", ")",
                    "-geometry", f"{round(W / 2 - ax):+d}{round(H - 20 - v['ground'] * k2):+d}", "-composite", f)
                args += ["-delay", str(delay), f]
            run(*args, os.path.join(HERE, f"{who}-{doing}.gif"))
            print(who, doing, "heights", [round(out[sheet, k]["tall"] * scale[sheet]) for k, _ in cells])

for who in sys.argv[1:] or CAST: cut(who)
