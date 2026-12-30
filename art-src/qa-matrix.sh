#!/bin/bash
# V5 visual QA matrix: the office at several strip heights × widths × desk counts, one contact sheet per height.
# Usage: qa-matrix.sh <outdir> [heights] [widths] [desks]
#   defaults: heights "170 320 520", widths "400 1400 2560", desks "1 12 24" (27 shots, ~7 min)
# Heights go through layout.resize (put back to 320 px however the run ends); widths and desk counts through
# qa-layout.sh (guarded: main.js is restored even on Ctrl+C). The Herdr window must be visible: macOS does not
# draw it while it is behind another app. Takes ~15 s per shot.
set -u
OUT=$1; mkdir -p "$OUT"
HS=${2:-"170 320 520"}; WS=${3:-"400 1400 2560"}; NS=${4:-"1 12 24"}
D="$(cd "$(dirname "$0")" && pwd)"
trap 'herdr-app do layout.resize '"'"'{"id":"office","px":320}'"'"' >/dev/null' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM; trap 'exit 129' HUP
for h in $HS; do
  herdr-app do layout.resize "{\"id\":\"office\",\"px\":$h}" >/dev/null
  row=()
  for w in $WS; do
    for n in $NS; do
      bash "$D/qa-layout.sh" "$OUT" "$w" "$n" 1 >/dev/null
      f="$OUT/ly-$w-$n-1.png"; c="$OUT/m-$h-$w-$n.png"
      # the strip: below the tab bar, h px tall on a 2x display, the first w logical px
      magick "$f" -crop $((w * 2 + 40))x$((h * 2 + 20))+440+86 +repage -resize 800x \
        -gravity north -background '#222' -splice 0x22 -font /System/Library/Fonts/Supplemental/Arial.ttf -fill '#eee' -pointsize 16 -annotate +0+2 "H $h · W $w · $n desks" "$c" 2>/dev/null \
        || magick "$f" -crop $((w * 2 + 40))x$((h * 2 + 20))+440+86 +repage -resize 800x "$c"
      row+=("$c")
    done
  done
  magick "${row[@]}" -append "$OUT/matrix-h$h.png"
  echo "H $h: $OUT/matrix-h$h.png"
done
herdr-app status | grep -A2 '"errors"'
