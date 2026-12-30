#!/bin/bash
# QA: the office in each atmosphere (and quality) with a render-time readout; main.js restored afterwards.
# Usage: qa-atmos.sh <outdir> <mode> <quality>     mode: morning|day|sunset|night   quality: low|balanced|high
set -u
OUT=$1; MODE=$2; QUAL=$3
M="$HOME/.config/herdr-app/mods/stoneage/main.js"
. "$(dirname "$0")/qa-guard.sh"; qa_guard_begin   # lock, backup, restore on ANY exit (Ctrl+C too)
python3 - "$M" "$MODE" "$QUAL" <<'EOF'
import sys
p, mode, qual = sys.argv[1:4]
s = open(p).read()
s = s.replace('const timeMode = this.timeMode = TIME_MODES.includes(shared("stoneage.timeMode")) ? shared("stoneage.timeMode") : "auto";',
              f'const timeMode = this.timeMode = "{mode}"; // TEMP-AT', 1)
s = s.replace('U.QUALITY.mode = ["low", "balanced", "high"].includes(shared("stoneage.quality")) ? shared("stoneage.quality") : "balanced";',
              f'U.QUALITY.mode = "{qual}"; // TEMP-AT', 1)
s = s.replace('    try { return this.renderOffice(cx); } finally { U.MOTION.reduced = false; }',
              '''    const t0 = performance.now(); // TEMP-AT
    try { const el = this.renderOffice(cx); const ms = performance.now() - t0; this.perf = [...(this.perf ?? []).slice(-59), ms];
      return div().size_full().relative().child(el).child(div().absolute().left(560).top(6).bg("#000").text_color("#ff0").text_size(10)
        .child(`render avg ${(this.perf.reduce((a, b) => a + b, 0) / this.perf.length).toFixed(1)} ms max ${Math.max(...this.perf).toFixed(1)} ms n=${this.perf.length}`)); }
    finally { U.MOTION.reduced = false; } // TEMP-AT''', 1)
open(p, "w").write(s)
EOF
grep -c TEMP-AT "$M" >/dev/null
sleep 14
herdr-app shot "$OUT/at-$MODE-$QUAL.png" >/dev/null 2>&1
qa_restore   # (restored now; the exit trap would do it too)
W=$(magick identify -format %w "$OUT/at-$MODE-$QUAL.png")
magick "$OUT/at-$MODE-$QUAL.png" -crop $((W-440))x636+440+86 +repage -resize 1800x "$OUT/at-$MODE-$QUAL-s.png"
