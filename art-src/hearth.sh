#!/bin/bash
# The fireplace beside the door: the drawn stones with cold logs (hearth.png, 1024 px, front parallel to the back wall like
# the kiln and the archive) + the grill's own flames (grillfire.gif) inside its mouth, over a flickering glow → hearth.gif.
# Then: ONLY=hearth python3 build_props.py; python3 apply_sizes.py; bash stills.sh
set -eu
cd "$(dirname "$0")"; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
MOUTH="path 'M 322,735 L 322,590 C 322,505 395,468 480,468 C 565,468 638,505 638,590 L 638,735 Z'"
magick -size 1024x1024 xc:none -fill white -draw "$MOUTH" "$T/mouth.png"
# the cut ends of the two front logs stay in front of the flames
magick -size 1024x1024 xc:none -fill white -draw "roundrectangle 372,672 428,728 24,24" -draw "roundrectangle 540,680 590,728 22,22" "$T/ends.png"
magick hearth.png "$T/ends.png" -compose DstIn -composite "$T/logs.png"
# the glow: brightest at the logs, gone at the arch
magick -size 1024x1024 xc:black -fill white -draw "ellipse 480,690 120,90 0,360" -blur 0x55 "$T/soft.png"
magick grillfire.gif -coalesce "$T/f-%02d.png"
i=0
for f in "$T"/f-*.png; do
  g=0.$((60 + (i * 5 % 4) * 6))   # the glow's strength, changing from frame to frame
  magick -size 1024x1024 xc:'#e8701c' \( "$T/soft.png" -evaluate multiply $g \) -alpha off -compose CopyOpacity -composite "$T/glow.png"
  magick "$f" -trim +repage -filter point -resize 250x255\! "$T/flame.png"
  magick "$T/glow.png" "$T/flame.png" -geometry +355+460 -compose over -composite "$T/mouth.png" -geometry +0+0 -compose DstIn -composite "$T/in.png"
  magick hearth.png "$T/in.png" -compose over -composite "$T/logs.png" -composite "$T/o-$(printf %02d $i).png"
  i=$((i + 1))
done
magick -dispose background -delay 8 -loop 0 "$T"/o-*.png hearth.gif
