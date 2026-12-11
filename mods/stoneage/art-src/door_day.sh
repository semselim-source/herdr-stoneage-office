#!/bin/bash
# Daytime door sprites: the torch beside the door unlit. The right stone pillar (which carries the lit torch and its
# warm glow) is replaced by the mirrored left pillar, then the unlit torch sprite (w-torch-off) is hung where the
# lit one was. assets/door.png → door-day.png, door-open.png → door-open-day.png. File px (4 per sprite px).
set -eu
A="$(cd "$(dirname "$0")/.." && pwd)/assets"
PX=46        # pillar width
TOP=30       # from this row down the pillar is swapped (the arch's crown above stays)
TCX=152      # torch centre x
TTOP=97      # top of the unlit torch (where the cup was)
TH=40        # unlit torch height
for n in door door-open; do
  in="$A/$n.png"; out="$A/$n-day.png"
  W=$(magick identify -format %w "$in"); H=$(magick identify -format %h "$in")
  # the open door's tied-back curtain hangs inside the left pillar strip: take a narrower strip there
  PX=46; [ "$n" = door-open ] && PX=36
  magick "$in" \( +clone -crop ${PX}x$((H-TOP))+0+${TOP} +repage -flop \) -geometry +$((W-PX))+${TOP} -compose copy -composite \
    \( "$A/w-torch-off.png" -filter point -resize x${TH} \) -gravity northwest -geometry +$((TCX-12))+${TTOP} -compose over -composite \
    "$out"
  # what is left of the flame just left of the swapped strip (open door): fire colours -> the pillar's mauve stone,
  # keeping a little of the pixel's own shading
  if [ "$n" = door-open ]; then
    X0=$((W-PX-12)); T=$(mktemp -d)
    magick "$out" -crop 14x55+${X0}+50 +repage "$T/r.png"
    magick "$T/r.png" -alpha off -fx "(r-b>0.25 && r>0.5)?1:0" -colorspace gray "$T/m.png"
    magick "$T/r.png" -fill "#8e7f86" -colorize 82% "$T/c.png"
    magick "$T/r.png" "$T/c.png" "$T/m.png" -compose over -composite "$T/o.png"
    magick "$out" "$T/o.png" -geometry +${X0}+50 -compose copy -composite "$out"
    rm -rf "$T"
  fi
done
echo ok
