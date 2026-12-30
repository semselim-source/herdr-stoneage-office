"""Shared pixel-art finishing step for every sprite build (ART-DIRECTION.md: one pixel size, one palette, hard edges).

Each frame is cropped, area-averaged down onto a real pixel grid (GRID file px per grid pixel, i.e. half a sprite
pixel), its alpha cut hard at 50 %, its colours snapped to the shared earthy palette (palette.png, no dithering),
then scaled back up with nearest-neighbour. Every sprite therefore has the same pixel size and the same colours.
"""
import os, subprocess, glob

HERE = os.path.dirname(os.path.abspath(__file__))
PALETTE = os.path.join(HERE, "palette.png")
SCALE = 4      # file px per sprite px
GRID = 2       # file px per grid pixel (half a sprite px: 1 logical px at the usual scale)
COLORS = 96

def run(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

def make_palette():
    """Build palette.png from the art sources (frame 0 of each), once; delete it to rebuild."""
    srcs = [f for f in sorted(glob.glob(os.path.join(HERE, "*.png")) + glob.glob(os.path.join(HERE, "*.gif")))
            if os.path.basename(f) not in ("palette.png",) and not os.path.basename(f).startswith(("win", "pano"))]
    args = ["magick"] + [f + "[0]" for f in srcs] + ["-background", "none", "-resize", "96x96",
            "+append", "-alpha", "off", "-colors", str(COLORS), "-unique-colors", PALETTE]
    run(*args)

def fire_palette():
    """The shared palette with warm flame yellows in place of its lime greens (a big fire came out lime): palette-fire.png."""
    dst = os.path.join(HERE, "palette-fire.png")
    if not os.path.exists(dst):
        if not os.path.exists(PALETTE): make_palette()
        run("magick", PALETTE, "-fill", "#ffc832", "-fuzz", "12%", "-opaque", "#cdd023",
            "(", "xc:#ffd84a", "xc:#ffe98a", "xc:#ffb020", "+append", ")", "+append", dst)
    return dst

def boss_palette():
    """The shared palette plus what only the boss wears: a true red for the tie, blue for the eyes, leopard gold."""
    dst = os.path.join(HERE, "palette-boss.png")
    if not os.path.exists(dst):
        if not os.path.exists(PALETTE): make_palette()
        run("magick", PALETTE, "(", *[f"xc:{c}" for c in ("#e8232b", "#b5161f", "#7d1018", "#ff5a4d", "#3b8fe6", "#1e5cb3", "#8fc4f5", "#f7a52e", "#d9831f", "#ffffff")], "+append", ")", "+append", dst)
    return dst

def cast_palette():
    """The shared palette plus the colours of the cast's own pictures (firefly jars, a starry shawl, a red tie...)."""
    dst = os.path.join(HERE, "palette-cast.png")
    if not os.path.exists(dst):
        if not os.path.exists(PALETTE): make_palette()
        cast = [os.path.join(HERE, w + ".png") for w in ("sef", "kodcu", "yerli", "kaya", "cakil", "patron", "courier")]
        run("magick", PALETTE, "(", *cast, "-background", "none", "-resize", "160x160", "+append", "-alpha", "off", "-colors", "112", "-unique-colors", ")", "+append", dst)
    return dst

PALETTE_OF = {w: cast_palette for w in ("sef", "kodcu", "yerli", "kaya", "cakil", "patron", "courier")}   # characters with a palette of their own

def palette_of(who):
    return PALETTE_OF[who]() if who in PALETTE_OF else None

def finish(src, out, tw, th, crop=None, mirror=False, palette=None):
    """src frame -> out (tw*SCALE x th*SCALE file px) on the shared grid and palette."""
    if not os.path.exists(PALETTE): make_palette()
    gw, gh = max(1, tw * SCALE // GRID), max(1, th * SCALE // GRID)
    cmd = ["magick", src]
    if crop: cmd += ["-crop", crop, "+repage"]
    if mirror: cmd += ["-flop"]
    cmd += ["-filter", "box", "-resize", f"{gw}x{gh}!", "-channel", "A", "-threshold", "50%", "+channel",
            "(", "+clone", "-alpha", "extract", ")",
            "(", "-clone", "0", "-alpha", "off", "-dither", "None", "-remap", palette or PALETTE, ")",
            "-delete", "0", "+swap", "-compose", "copyopacity", "-composite",
            "-filter", "point", "-scale", f"{tw * SCALE}x{th * SCALE}!", out]
    run(*cmd)
