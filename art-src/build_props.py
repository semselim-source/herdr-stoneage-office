#!/usr/bin/env python3
"""Stone-age office props: art-src/<src> -> assets/<name>.(png|webp), sizes merged into sizes.json.
Usage: build_props.py            (all props whose source exists)"""
import json, os, subprocess, tempfile, glob
from pixfix import finish, fire_palette

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.environ.get("STONEAGE_MOD") or os.path.join(os.path.expanduser(os.environ.get("HERDR_APP_HOME", "~/.config/herdr-app")), "mods", "stoneage"), "assets")
SCALE = 4

def run(*a):
    return subprocess.run(a, check=True, capture_output=True, text=True).stdout

# name: (source, "w"|"h", sprite px)   .gif sources become looping .webp (LIVE props)
PROPS = {
    "counter": ("grill.gif", "w", 52),
    "counter-half": ("grill-half.gif", "w", 52),
    "counter-little": ("grill-little.gif", "w", 52),
    "counter-bones": ("grill-bones.gif", "w", 52),
    "counter-raw": ("grill-raw.gif", "w", 52),
    "counter-charred": ("grill-charred.gif", "w", 52),
    "counter-fire": ("grill-fire.gif", "w", 52),
    "counter-fx": ("grillfire.gif", "w", 36),     # the blaze over the charred grill when it catches fire (own art, 12 frames)
    "floorlamp": ("torch.gif", "h", 45),
    "rug": ("pelt.png", "w", 60),
    "cattree": ("nest.png", "h", 58),
    "t-catbowl": ("bowl.png", "w", 14),
    "t-yarn": ("bonetoy.png", "w", 13),
    "monstera": ("fern.png", "h", 59),
    "fig": ("treefern.png", "h", 92),   # tall slender tree fern in a clay pot (was the short cycad.png, 48)
    "palm": ("palmcycad.png", "h", 92), # tall palm-like cycad in a stone pot
    "t-roomba": ("armadillo.png", "w", 16),
    "t-mug": ("cup.png", "w", 11),
    "t-mug-claude": ("cup.png", "w", 11),
    "t-mug-codex": ("cup.png", "w", 11),
    "t-mug-gemini": ("cup.png", "w", 11),
    "t-mug-cursor": ("cup.png", "w", 11),
    "t-mug-opencode": ("cup.png", "w", 11),
    "t-mug-amp": ("cup.png", "w", 11),
    "t-keyboard": ("keyboard.png", "w", 16),
    "door-open": ("door-open.png", "h", 59),
    "w-tv": ("walltv.png", "w", 42),
    "fg-top-l": ("fg-top-l.png", "h", 64),                  # V6 foreground frame: roots hanging into the top-left corner
    "fg-top-r": ("fg-top-r.png", "h", 64),                  # …and the top-right corner
    "fg-corner-l": ("fg-corner-l.png", "h", 56),            # fern and boulder silhouette, bottom-left corner
    "fg-corner-r": ("fg-corner-r.png", "h", 56),            # …mirrored, bottom-right corner
    "t-glowshrooms": ("glowshrooms.png", "h", 22),          # glowing cave mushrooms at the wall's foot
    "w-alarmbird": ("alarmbird-calm.png", "h", 46),        # caged red dino-bird: dozing (no alarm)
    "w-alarmbird-alarm": ("alarmbird-alarm.png", "h", 46),  # …screaming in its cage (alarm)
    "t-tortoise": ("tortoise.png", "h", 17),
    "couch-lavender": ("couch.png", "w", 88),  # room for two people sitting (was 60: a footstool next to them)
    "desk-side-a": ("desk-side-a.png", "w", 40),
    "desk-ang-a": ("desk-ang-a.png", "w", 34),
    "desk-ang-b": ("desk-ang-b.png", "w", 36),
    "t-seat": ("seat.png", "w", 19),  # the same size as the seat in the seated sprites (p-*-typeside)
    "w-birdnest": ("birdnest.png", "w", 34),
    "t-dinonest": ("dinonest.png", "w", 34),
    "t-tortoisehome": ("tortoisehome.png", "w", 54),
    "desk-side-b": ("desk-side-b.png", "w", 40),
    "m-crumbs-a": ("mess-crumbs-a.png", "w", 18),
    "m-crumbs-b": ("mess-crumbs-b.png", "w", 18),
    "m-bone": ("mess-bone.png", "w", 14),
    "m-scraps": ("mess-scraps.png", "w", 15),
    "m-puddle": ("mess-puddle.png", "w", 26),
    "t-tablet": ("tablet.png", "w", 14),
    "w-tally": ("tally.png", "w", 40),
    "hang-ivy": ("hang-gourd.png", "h", 34),
    "hang-pink": ("hang-herbs.png", "h", 34),
    "w-garland": ("garland.png", "h", 12),
    "clock-cat": ("alarmclock-face.png", "h", 44),
    "clock-ring": ("alarmclock-ring.gif", "h", 44),
    "umbrellas": ("spears.png", "h", 42),
    "w-shelf": ("shelf.png", "h", 59),
    "w-totem": ("totem.png", "h", 62),
    "w-drum": ("drum.png", "h", 36),
    "pic-cave": ("cavepaint.png", "w", 34),
    "t-ammonite": ("ammonite.png", "w", 11),
    "t-amber": ("amber.png", "w", 10),
    "t-mammoth": ("mammoth.png", "w", 13),
    "t-flower": ("flower.png", "h", 14),
    "t-trilobite": ("trilobite.png", "w", 12),
    "t-bonetoy": ("bonetoy.png", "w", 13),
    "t-bell": ("conch.png", "w", 12),
    "w-torch": ("walltorch.gif", "h", 24),
    # cozy cave furnishing (2026-12-12): ceiling beam, hanging vines, banner, wall shelves, desk rugs, desk clutter, hearth
    "w-beam": ("beam.png", "h", 9),
    "w-vines1": ("vines1.png", "h", 34),
    "w-vines2": ("vines2.png", "h", 24),
    "w-banner-hand": ("banner-hand.png", "h", 34),   # cave-painting hand print (the tusk+axe banner read as hammer & sickle)
    "w-banner-sun": ("banner-sun.png", "h", 34),     # spiral sun
    "w-shelf-books": ("shelf-books.png", "w", 46),
    "w-shelf-potions": ("shelf-potions.png", "w", 46),
    "rug-red": ("rug-red.png", "w", 58),
    "rug-rust": ("rug-rust.png", "w", 58),
    "t-clutter-books": ("clutter-books.png", "w", 15),
    "t-clutter-star": ("clutter-star.png", "w", 15),
    "hearth": ("hearth.gif", "w", 42),
    "w-torch-off": ("walltorch-off.png", "w", 8),
    "w-torch-fx": ("torchflame.gif", "h", 16),   # the lit torch's flame (own art, 12 frames), drawn over w-torch-off above the light  # unlit by day: same width as the lit torch, so the same scale
    # the machines stand in the school desks' projection (front parallel to the wall, depth up-right). Heights differ
    # so the BODY is the same size in every state (smoke, flames, the bowl add to the box); offsets: MACHINE_SHIFT, main.js
    "m-tulpar-busy": ("m-tulpar-busy.gif", "h", 60),
    "m-tulpar-idle": ("m-tulpar-idle.gif", "h", 60),
    "m-tulpar-max": ("m-tulpar-max.gif", "h", 60),
    "m-tulpar-drink": ("m-tulpar-drink.gif", "h", 65),
    "m-tengri-busy": ("m-tengri-busy.gif", "h", 61),
    "m-tengri-idle": ("m-tengri-idle.gif", "h", 60),
    "m-tengri-double": ("m-tengri-double.gif", "h", 63),
    "m-tengri-overload": ("m-tengri-overload.gif", "h", 68),
    "m-tamga-busy": ("m-tamga-busy.gif", "h", 55),
    "m-tamga-idle": ("m-tamga-idle.gif", "h", 56),
    "m-tamga-alarm": ("m-tamga-alarm.gif", "h", 56),
    "m-tamga-ok": ("m-tamga-ok.gif", "h", 56),
    # MERGEN (the control station): a stone-slab laptop with a fox scribe; busy is taller by the sparks over the screen
    "m-mergen-idle": ("m-mergen-idle.gif", "h", 66),
    "m-mergen-busy": ("m-mergen-busy.gif", "h", 69),
}

WHITE_BG = {"torch.gif"}

def clean(src, dst):
    run("magick", src, "-channel", "A", "-threshold", "50%", "+channel", "-shave", "4x4",
        "-bordercolor", "none", "-border", "4x4", dst)

def bbox(files):
    x0 = y0 = 10**9; x1 = y1 = 0
    for f in files:
        wh, x, y = run("magick", f, "-format", "%@", "info:").split("+")
        w, h = map(int, wh.split("x")); x, y = int(x), int(y)
        x0, y0, x1, y1 = min(x0, x), min(y0, y), max(x1, x + w), max(y1, y + h)
    return x0, y0, x1 - x0, y1 - y0

def build(name, src, axis, px):
    p = os.path.join(HERE, src)
    with tempfile.TemporaryDirectory() as tmp:
        if src.endswith(".gif"):
            run("magick", p, "-coalesce", os.path.join(tmp, "raw-%03d.png"))
            if src in WHITE_BG:
                for r in glob.glob(os.path.join(tmp, "raw-*.png")):
                    run("magick", r, "-shave", "6x6", "-alpha", "set", "-fuzz", "10%", "-fill", "none",
                        "-draw", "color 0,0 floodfill", "-draw", "color 0,%[fx:h-1] floodfill",
                        "-bordercolor", "none", "-border", "6x6", r)
            raws = sorted(glob.glob(os.path.join(tmp, "raw-*.png")))
            delays = [max(60, int(d) * 10) for d in run("magick", p, "-format", "%T\n", "info:").split()]
        else:
            raws, delays = [p], None
        fs = []
        for i, r in enumerate(raws):
            c = os.path.join(tmp, f"c-{i:03d}.png"); clean(r, c); fs.append(c)
        x, y, w, h = bbox(fs)
        if axis == "w": tw, th = px, max(1, round(h * px / w))
        else: th, tw = px, max(1, round(w * px / h))
        outs = []
        for i, f in enumerate(fs):
            o = os.path.join(tmp, f"o-{i:03d}.png")
            finish(f, o, tw, th, crop=f"{w}x{h}+{x}+{y}", palette=fire_palette() if name.startswith("m-tengri") or name == "hearth" else None); outs.append(o)
        if delays:
            args = ["img2webp", "-loop", "0", "-lossless"]
            for o, d in zip(outs, delays): args += ["-d", str(d), o]
            run(*args, "-o", os.path.join(OUT, name + ".webp"))
        else:
            run("cp", outs[0], os.path.join(OUT, name + ".png"))
    return [tw, th], bool(delays)

# The office pet (a baby dino in place of the cat): name -> (source, height in sprite px)
PET = {"ptero-fly": ("ptero.gif", 20), "ptero-perch": ("ptero-perch.gif", 16), "ptero-away": ("ptero-away.gif", 22), "chase-dino": ("chase-dino.gif", 13), "chase-sabre": ("chase-sabre.gif", 15), "chase-momdino": ("chase-momdino.gif", 22), "chase-caveman": ("chase-caveman.gif", 15), "chase-bird": ("chase-bird.gif", 24), "cat-walk": ("dino-walk.gif", 32), "cat-sit": ("dino-sit.gif", 32), "cat-sleep": ("dino-sleep.gif", 22), "cat-lick": ("dino-lick.gif", 32), "cat-walkup": ("dino-walkup.gif", 32), "cat-walkdown": ("dino-walkdown.gif", 32), "mammoth-walkup": ("mammoth-walkup.gif", 28), "mammoth-walkdown": ("mammoth-walkdown.gif", 28), "baby-walkup": ("baby-walkup.gif", 18), "baby-walkdown": ("baby-walkdown.gif", 18), "tortoise-walkup": ("tortoise-walkup.gif", 17), "tortoise-walkdown": ("tortoise-walkdown.gif", 17), "tortoise-walk": ("tortoise-walk.gif", 17), "tortoise-sweep": ("tortoise-sweep.gif", 17), "baby-cry": ("baby-cry.gif", 20), "baby-walk": ("baby-walk.gif", 18), "baby-sit": ("baby-sit.gif", 20), "mammoth-walk": ("mammoth-walk.gif", 28), "mammoth-sit": ("mammoth-sit.gif", 30), "mammoth-sleep": ("mammoth-sleep.gif", 20), "mammoth-drink": ("mammoth-drink.gif", 28), "mammoth-spray": ("mammoth-spray.gif", 30), "lakemonster": ("lakemonster.gif", 26), "pteroflock": ("pteroflock.gif", 16)}

def pet(name, src, px, mirror):
    p = os.path.join(HERE, src)
    with tempfile.TemporaryDirectory() as tmp:
        run("magick", p, "-coalesce", os.path.join(tmp, "raw-%03d.png"))
        delays = [max(60, int(d) * 10) for d in run("magick", p, "-format", "%T\n", "info:").split()]
        fs = []
        for i, r in enumerate(sorted(glob.glob(os.path.join(tmp, "raw-*.png")))):
            c = os.path.join(tmp, f"c-{i:03d}.png"); clean(r, c); fs.append(c)
        x, y, w, h = bbox(fs)
        th, tw = px, max(1, round(w * px / h))
        outs = []
        for i, f in enumerate(fs):
            o = os.path.join(tmp, f"o-{i:03d}.png")
            finish(f, o, tw, th, crop=f"{w}x{h}+{x}+{y}", mirror=mirror); outs.append(o)
        args = ["img2webp", "-loop", "0", "-lossless"]
        for o, d in zip(outs, delays): args += ["-d", str(d), o]
        run(*args, "-o", os.path.join(OUT, name + ("-l" if mirror else "") + ".webp"))
    return [tw, th, -(tw // 2), -th]

def main():
    sizes = json.load(open(os.path.join(HERE, "sizes.json")))
    # ONLY=name,name builds just those props or animals: a quick rebuild after changing one piece of art
    only = set(filter(None, os.environ.get("ONLY", "").split(",")))
    for name, (src, px) in PET.items():
        if only and name not in only: continue
        if os.path.exists(os.path.join(HERE, src)):
            for m in (False, True):
                sizes["ANIM"][name + ("-l" if m else "")] = pet(name, src, px, m)
    live = set(sizes.get("LIVE", []))
    for name, (src, axis, px) in PROPS.items():
        if only and name not in only: continue
        if not os.path.exists(os.path.join(HERE, src)):
            print("skip (no source yet):", name); continue
        sizes["SIZE"][name], is_anim = build(name, src, axis, px)
        if is_anim: live.add(name)
    sizes["LIVE"] = sorted(live)
    json.dump(sizes, open(os.path.join(HERE, "sizes.json"), "w"), indent=1)
    print("ok", len(sizes["SIZE"]), "sizes; LIVE", sizes["LIVE"])

main()
