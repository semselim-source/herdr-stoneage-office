#!/bin/bash
# Remove light, greyish halo pixels left from a generated background: only those connected to the transparent
# outside (grown 8 px inward step by step), so outlined light details (a bone, eye highlights) stay; and enclosed
# pockets of pure neutral grey big enough to be leftover background.
# Usage: dehalo.sh <in.gif> <out.gif>
set -eu
IN=$1; OUT=$2
T=$(mktemp -d)
magick "$IN" -coalesce "$T/f-%03d.png"
DELAYS=$(magick "$IN" -format "%T\n" info:)
for f in "$T"/f-*.png; do
  # transparent outside (white = transparent)
  magick "$f" -alpha extract -threshold 50% -negate "$T/t.png"
  # candidate halo colour: light and low saturation
  magick "$f" -alpha off -fx "(max(r,max(g,b))>0.74 && (max(r,max(g,b))-min(r,min(g,b)))<0.2)?1:0" -colorspace gray "$T/c.png"
  for i in 1 2 3 4 5 6 7 8; do
    magick "$T/t.png" -morphology Dilate Square:1 "$T/c.png" -compose multiply -composite "$T/grow.png"
    magick "$T/t.png" "$T/grow.png" -compose lighten -composite "$T/t.png"
  done
  # plus enclosed pockets of leftover background: pure neutral light grey (no colour at all, unlike bone or skin),
  # big enough to survive an opening (tiny eye glints and teeth do not)
  magick "$f" -alpha off -fx "(max(r,max(g,b))>0.72 && (max(r,max(g,b))-min(r,min(g,b)))<0.07)?1:0" -colorspace gray \
    -morphology Open Disk:2.5 "$T/n.png"
  magick "$T/t.png" "$T/n.png" -compose lighten -composite "$T/t.png"
  # new alpha = old alpha AND NOT outside
  magick "$f" \( "$T/t.png" -negate \) -alpha off -compose copy_opacity -composite "$T/m.png"
  magick "$f" -alpha extract "$T/a.png"
  magick "$T/a.png" \( "$T/t.png" -negate \) -compose multiply -composite "$T/a2.png"
  magick "$f" "$T/a2.png" -alpha off -compose copy_opacity -composite "$f"
done
args=()
i=0
for f in "$T"/f-*.png; do
  d=$(echo "$DELAYS" | sed -n "$((i+1))p"); args+=(-delay "${d:-10}" "$f"); i=$((i+1))
done
magick -dispose background "${args[@]}" -loop 0 "$OUT"
rm -rf "$T"
