#!/bin/bash
# QA screenshot of the office at a forced hour (sky + lights), main.js restored afterwards.
# Usage: qa-shot.sh <hour 0-23> <out.png>     (strip crop written next to it as <out>-strip.png)
set -u
H=$1; OUT=$2
M="$HOME/.config/herdr-app/mods/stoneage/main.js"
. "$(dirname "$0")/qa-guard.sh"; qa_guard_begin   # lock, backup, restore on ANY exit (Ctrl+C too)
python3 - "$M" "$H" <<'EOF'
import sys
p, h = sys.argv[1], sys.argv[2]
s = open(p).read()
s = s.replace("function sky(hour) {", f"function sky(hour) {{ hour = {h}; // TEMP-QA", 1)
s = s.replace("this.now.getHours();", f"{h}; // TEMP-QA", 1)
open(p, "w").write(s)
EOF
sleep 6
herdr-app shot "$OUT" >/dev/null 2>&1
qa_restore   # (restored now; the exit trap would do it too)
W=$(magick identify -format %w "$OUT"); HH=$(magick identify -format %h "$OUT")
# the office strip: below the tab bar, about the top quarter of the window
magick "$OUT" -crop $((W*93/100))x$((HH*27/100))+$((W*7/100))+$((HH*2/100)) +repage "${OUT%.png}-strip.png"
