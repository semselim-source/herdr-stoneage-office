#!/bin/bash
# QA: the office at several strip heights (layout.resize, restored to 320 at the end), noon light.
# Usage: qa-sizes.sh <outdir>
set -u
OUT=$1; mkdir -p "$OUT"
D="$(cd "$(dirname "$0")" && pwd)"
# the strip is put back to 320 px however the run ends (Ctrl+C included)
trap 'herdr-app do layout.resize '"'"'{"id":"office","px":320}'"'"' >/dev/null' EXIT
trap 'exit 130' INT; trap 'exit 143' TERM; trap 'exit 129' HUP
for px in 200 320 480; do
  herdr-app do layout.resize "{\"id\":\"office\",\"px\":$px}" >/dev/null
  bash "$D/qa-shot.sh" 12 "$OUT/size-$px.png"
  W=$(magick identify -format %w "$OUT/size-$px.png"); H=$(magick identify -format %h "$OUT/size-$px.png")
  # crop the strip: from below the tab bar to the strip's height (2x display) plus a little
  magick "$OUT/size-$px.png" -crop $((W*93/100))x$((px*2+110))+$((W*7/100))+0 +repage -resize 1600x "$OUT/size-$px-s.png"
done
herdr-app status | grep -A2 '"errors"'
