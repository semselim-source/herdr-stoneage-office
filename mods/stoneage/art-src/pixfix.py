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

def finish(src, out, tw, th, crop=None, mirror=False):
    """src frame -> out (tw*SCALE x th*SCALE file px) on the shared grid and palette."""
    if not os.path.exists(PALETTE): make_palette()
    gw, gh = max(1, tw * SCALE // GRID), max(1, th * SCALE // GRID)
    cmd = ["magick", src]
    if crop: cmd += ["-crop", crop, "+repage"]
    if mirror: cmd += ["-flop"]
    cmd += ["-filter", "box", "-resize", f"{gw}x{gh}!", "-channel", "A", "-threshold", "50%", "+channel",
            "(", "+clone", "-alpha", "extract", ")",
            "(", "-clone", "0", "-alpha", "off", "-dither", "None", "-remap", PALETTE, ")",
            "-delete", "0", "+swap", "-compose", "copyopacity", "-composite",
            "-filter", "point", "-scale", f"{tw * SCALE}x{th * SCALE}!", out]
    run(*cmd)
