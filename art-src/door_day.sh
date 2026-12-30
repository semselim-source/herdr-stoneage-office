#!/bin/bash
# Daytime door sprites: the torch beside the door unlit. The right stone pillar (which carries the lit torch and its
# warm glow) is replaced by the mirrored left pillar, then the unlit torch sprite (w-torch-off) is hung where the
# lit one was. assets/door.png → door-day.png, door-open.png → door-open-day.png. File px (4 per sprite px).
set -eu
A="${STONEAGE_MOD:-${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/stoneage}/assets"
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
# The open door shares the closed door's stones: only the doorway (an arch polygon, sprite px below) is taken from
# the open sprite, its interior widened 92 -> 104 file px to cover the closed curtain's whole width. Without this the
# frame's stones jump every time the door opens (the two generated images have different masonry).
T=$(mktemp -d)
P="8,58 8,17 9,16 10,15 11,14 13,13 21,13 24,14 26,15 28,16 30,17 32,18 33,19 33,58"
PF=$(echo $P | awk '{for(i=1;i<=NF;i++){split($i,a,",");printf "%d,%d ", a[1]*4, a[2]*4}}')
magick -size 184x236 xc:black -fill white -draw "polygon $PF" "$T/mask.png"
magick "$A/door-open-day.png" -crop 92x236+32+0 +repage -filter point -resize 104x236\! "$T/inner.png"
magick "$A/door-open-day.png" "$T/inner.png" -geometry +32+0 -compose copy -composite "$T/wide.png"
magick "$A/door-day.png" \( "$T/wide.png" "$T/mask.png" -alpha off -compose copy_opacity -composite \) -compose over -composite "$A/door-open-day.png"
rm -rf "$T"
echo ok
