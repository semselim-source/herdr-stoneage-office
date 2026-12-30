#!/bin/bash
# QA: lay the office out as if the strip were W px wide with N desks (main.js restored afterwards).
# Usage: qa-layout.sh <outdir> <W> <desks> [machines:1|0]
set -u
OUT=$1; WW=$2; N=$3; MACH=${4:-1}
M="$HOME/.config/herdr-app/mods/stoneage/main.js"
. "$(dirname "$0")/qa-guard.sh"; qa_guard_begin   # lock, backup, restore on ANY exit (Ctrl+C too)
python3 - "$M" "$WW" "$N" "$MACH" <<'EOF'
import sys
p, w, n, mach = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
s = open(p).read()
s = s.replace("    const { width: W, height: H } = this.size;", f"    const {{ height: H }} = this.size; const W = {w}; // TEMP-LY", 1)
s = s.replace("const deskCount = Math.max(MIN_DESKS, here.length,", f"const deskCount = Math.max({n}, MIN_DESKS, here.length,", 1)
if mach == "0":
    s = s.replace('this.machinesOn = loadNumber("office.machines") === 1;', 'this.machinesOn = false; // TEMP-LY', 1)
    s = s.replace('if (this.pulse && !this.machinesOn) { this.machinesOn = true;', 'if (false) { this.machinesOn = true;', 1)
open(p, "w").write(s)
EOF
sleep 10
herdr-app shot "$OUT/ly-$WW-$N-$MACH.png" >/dev/null 2>&1
qa_restore   # (restored now; the exit trap would do it too)
magick "$OUT/ly-$WW-$N-$MACH.png" -crop $((WW*2+40))x636+440+86 +repage -resize $((WW+20))x "$OUT/ly-$WW-$N-$MACH-s.png"
