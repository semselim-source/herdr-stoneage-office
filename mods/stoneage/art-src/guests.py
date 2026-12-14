#!/usr/bin/env python3
"""Cut the guests from the future (guests/<who>.png, 4x2 sheets; guests/backs.png, 3x2) into assets/p-<who>-*.webp.

    python3 art-src/guests.py && python3 art-src/apply_sizes.py && sh art-src/stills.sh

They hover or roll, so an animation is two drawn frames plus a bob of 1-2 sprite px. A guest's cells share one
scale and one body centre (the middle of the cell), so poses never jump when one follows another. They have their
own palette (palette-guests.png): the office's stone colours have no cyan, violet or electric blue."""
import json, os, subprocess, tempfile
from pixfix import finish, SCALE

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "guests")
OUT = os.path.join(HERE, "..", "assets")
PAL = os.path.join(SRC, "palette-guests.png")
CW, CH = 512, 680                       # a cell of a 4x2 sheet
BW = 682                                # a cell of backs.png

def run(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout

# who: sheet px per sprite px, how far the lowest pixel floats over the ground, index in backs.png
WHO = {"roket": (9.8, 2, 0), "nova": (9.6, 4, 1), "piksel": (10.2, 1, 2), "dede": (11.2, 2, 3), "civata": (10.0, 0, 4), "bip": (14.5, 0, 5)}

def hover(a, b, up=2, ms=130):
    """a and b take turns while the body rises and sinks `up` px."""
    ys = list(range(0, up + 1)) + list(range(up - 1, 0, -1))
    return [((a, b)[i % 2], -y, ms) for i, y in enumerate(ys * (1 if len(ys) % 2 == 0 else 2))]
def blink(a, b, up=1):
    out = [(a, 0, 420), (a, -up, 420), (a, 0, 420), (a, -up, 420), (b, 0, 150)] if up else [(a, 0, 1900), (b, 0, 160)]
    return out

# animation: [(cell 1-8, rise, ms)]; cell 0 = the back view
FLY = {"walk": hover(1, 2), "walkup": [(0, 0, 160), (0, -1, 160), (0, -2, 160), (0, -1, 160)], "walkdown": blink(3, 4), "stand": blink(3, 4)}
WAVE = [(5, 0, 340), (6, -1, 340)]
ANIMS = {
    "roket": {**FLY, "wave": [(3, 0, 200), (6, -1, 420), (3, 0, 160), (6, -1, 420)], "eat": [(7, 0, 900), (8, -1, 260), (8, 0, 260), (8, -1, 260)]},
    "nova": {**FLY, "wave": WAVE, "photo": [(7, 0, 700), (7, -1, 700), (8, 0, 130), (7, 0, 500)]},
    "piksel": {**FLY, "wave": WAVE, "cheer": [(7, -2, 260), (8, 0, 260)]},
    "dede": {**FLY, "wave": WAVE, "nap": [(7, 0, 1100), (8, 0, 1100)]},
    "civata": {"walk": [(1, 0, 110), (2, 0, 110)], "walkup": [(0, 0, 140), (0, -1, 140)], "walkdown": blink(3, 4, 0), "stand": blink(3, 4, 0),
               "wave": [(3, 0, 300), (5, 0, 200), (6, 0, 900), (5, 0, 200)], "glitch": [(7, 0, 180), (8, 0, 180)], "serve": [(1, 0, 1200), (1, -1, 300)]},
    "bip": {"walk": [(1, 0, 120), (2, -1, 120)], "walkup": [(0, 0, 120), (0, -1, 120)], "walkdown": blink(3, 4, 0), "stand": blink(3, 4, 0),
            "wave": [(6, 0, 170), (5, 0, 260), (6, 0, 170), (3, 0, 500)], "nap": [(7, 0, 900), (8, 0, 900)]},
}

def bbox(png):
    """x, y, w, h of what will be left after the alpha threshold."""
    g = run("magick", png, "-channel", "A", "-threshold", "50%", "+channel", "-format", "%@", "info:").strip()
    wh, x, y = g.split("+"); w, h = wh.split("x")
    return int(x), int(y), int(w), int(h)

def main():
    sizes = json.load(open(os.path.join(HERE, "sizes.json")))
    sheets = [os.path.join(SRC, f"{w}.png") for w in WHO] + [os.path.join(SRC, "backs.png")]
    run("magick", *sheets, "-background", "#808080", "-alpha", "remove", "-filter", "box", "-resize", "25%", "+append", "+dither", "-colors", "160", "-unique-colors", PAL)
    run("magick", os.path.join(SRC, "portal.png"), "-background", "#808080", "-alpha", "remove", "-resize", "25%", "+dither", "-colors", "64", "-unique-colors", os.path.join(SRC, "palette-portal.png"))
    with tempfile.TemporaryDirectory() as tmp:
        def webp(frames, name):
            args = ["img2webp", "-loop", "0", "-lossless"]
            for f, ms in frames: args += ["-d", str(ms), f]
            run(*args, "-o", os.path.join(OUT, name + ".webp"))
        for who, (k, gap, bi) in WHO.items():
            cells, box = {}, {}
            for c in range(9):
                p = cells[c] = os.path.join(tmp, f"{who}-{c}.png")
                if c: run("magick", os.path.join(SRC, f"{who}.png"), "-crop", f"{CW}x{CH}+{(c-1)%4*CW}+{(c-1)//4*CH}", "+repage", p)
                else:
                    # the back view: brought to the size and foot line of the front one (cell 3)
                    raw = os.path.join(tmp, "raw.png")
                    run("magick", os.path.join(SRC, "backs.png"), "-crop", f"{BW}x{CH}+{bi%3*BW}+{bi//3*CH}", "+repage", raw)
                    x, y, w, h = bbox(raw)
                    run("magick", os.path.join(SRC, f"{who}.png"), "-crop", f"{CW}x{CH}+{2*CW}+0", "+repage", os.path.join(tmp, "front.png"))
                    fx, fy, fw, fh = bbox(os.path.join(tmp, "front.png"))
                    run("magick", raw, "-crop", f"{w}x{h}+{x}+{y}", "+repage", "-resize", f"x{fh}", "-background", "none",
                        "-gravity", "north", "-splice", f"0x{fy}", "-extent", f"{CW}x{CH}", p)
                box[c] = bbox(p)
            for anim, frames in ANIMS[who].items():
                used = {c for c, _, _ in frames}
                foot = max(box[c][1] + box[c][3] for c in used)          # the animation's lowest pixel: the ground line
                top = min(box[c][1] for c in used)
                rise = max(-r for _, r, _ in frames)
                half = max(max(CW / 2 - box[c][0], box[c][0] + box[c][2] - CW / 2) for c in used)
                tw, th = 2 * (int(half / k) + 1), int((foot - top) / k) + 1
                w, h = round(tw * k), round(th * k)
                for mirror in ((False, True) if anim not in ("walkup", "walkdown", "stand") else (False,)):
                    name, outs = f"p-{who}-{anim}" + ("-l" if mirror else ""), []
                    for i, (c, r, ms) in enumerate(frames):
                        flat, o = os.path.join(tmp, "flat.png"), os.path.join(tmp, f"{name}-{i}.png")
                        run("magick", cells[c], "-background", "none", "-gravity", "NorthWest", "-crop", f"{w}x{h}+{round(CW/2 - w/2)}+{foot - h}!", "-flatten", "+repage", flat)
                        finish(flat, o, tw, th, mirror=mirror, palette=PAL)
                        # room above for the rise, the frame moved up by it
                        run("magick", o, "-background", "none", "-gravity", "south", "-splice", f"0x{-r * SCALE}", "-gravity", "south", "-extent", f"{tw*SCALE}x{(th+rise)*SCALE}", o)
                        outs.append((o, ms))
                    webp(outs, name)
                    if anim == "stand": run("magick", outs[0][0], os.path.join(OUT, f"p-{who}.png")); sizes["SIZE"][f"p-{who}"] = [tw, th + rise]
                    sizes["ANIM"][name] = [tw, th + rise, -(tw // 2), -(th + rise) - gap]
            print(who, {a: sizes["ANIM"][f"p-{who}-{a}"][:2] for a in ANIMS[who]})
        # the time portal: eight frames of one turn
        k, outs = 7.6, []
        x, y, w0, h0 = 110, 99, 292, 421
        tw, th = round(w0 / k), round(h0 / k)
        for i in range(8):
            o = os.path.join(tmp, f"portal-{i}.png")
            finish(os.path.join(SRC, "portal.png"), o, tw, th, crop=f"{w0}x{h0}+{i%4*CW+x}+{i//4*CH+y}", palette=os.path.join(SRC, "palette-portal.png"))
            outs.append((o, 90))
        webp(outs, "portal"); sizes["SIZE"]["portal"] = [tw, th]; sizes["LIVE"] = sorted(set(sizes["LIVE"]) | {"portal"})
    json.dump(sizes, open(os.path.join(HERE, "sizes.json"), "w"), indent=1)
main()
