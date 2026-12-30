#!/usr/bin/env python3
"""Cut the boss's pose sheets (poses/patron-1.png, -2.png: 4x2 cells, the poses in pairs) into patron-<doing>.gif for
build.py. Every cell is put on one ground line, his feet in the middle, so only the arms and the head move.
Then: walksheet.py patron-walk patron-walkup patron-walkdown; ONLY=patron build.py; typeside.py patron; apply_sizes.py; stills.sh"""
import os, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
# doing: (sheet, [(cell 1-8, 1/100 s)])
POSES = {"drink": (1, [(1, 220), (2, 110)]), "eat": (1, [(3, 90), (4, 28), (3, 14), (4, 28)]), "help": (1, [(5, 32), (6, 32)]), "cheer": (1, [(7, 28), (8, 28)]),
         "order": (2, [(1, 45), (2, 70), (1, 35)]), "give": (2, [(3, 60), (4, 160)]), "nap": (2, [(5, 130), (6, 130)]), "read": (2, [(7, 260), (8, 90)])}
def run(*a): return subprocess.run(a, check=True, capture_output=True, text=True).stdout
for doing, (sheet, cells) in POSES.items():
    src = os.path.join(HERE, "poses", f"patron-{sheet}.png")
    W, H = map(int, run("magick", src, "-format", "%w %h", "info:").split()); cw, ch = W // 4, H // 2
    with tempfile.TemporaryDirectory() as tmp:
        args = ["magick", "-dispose", "previous", "-loop", "0"]
        for i, (c, d) in enumerate(cells):
            f = os.path.join(tmp, f"{i}.png")
            run("magick", src, "-crop", f"{cw}x{ch}+{(c-1)%4*cw}+{(c-1)//4*ch}", "+repage", "-channel", "A", "-threshold", "60%", "+channel", f)
            # the middle of his feet goes to the middle of the frame, so he stands still from one pose to the next
            wh, x, y = run("magick", f, "-format", "%@", "info:").strip().split("+"); w, h = map(int, wh.split("x"))
            fw, fx, _ = run("magick", f, "-crop", f"{cw}x50+0+{int(y)+h-50}", "+repage", "-format", "%@", "info:").strip().split("+")
            mid = int(fx) + int(fw.split("x")[0]) // 2
            run("magick", "-size", f"{cw+300}x{ch}", "xc:none", f, "-geometry", f"{(cw+300)//2-mid:+d}{ch-10-int(y)-h:+d}", "-composite", f)
            print(doing, c, "feet at", mid, "height", h)
            args += ["-delay", str(d), f]
        run(*args, os.path.join(HERE, f"patron-{doing}.gif"))
