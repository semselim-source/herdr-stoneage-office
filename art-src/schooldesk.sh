#!/bin/sh
# The classroom's school desk (t-schooldesk): drawn pixel by pixel at sprite scale (25x32, feet on the bottom row),
# three-quarter view like the agents' desks, its long side running back into the room (the pupil sits at its right, like the agents at theirs), then scaled 4x with point filtering into assets/.
# Run from mods/stoneage:  sh art-src/schooldesk.sh
set -eu
magick -size 25x32 xc:none +antialias \
 -fill '#3b2414' -draw "rectangle 13,9 15,22" -draw "rectangle 19,7 21,20" \
 -fill '#5a3a22' -draw "rectangle 14,9 14,21" -draw "rectangle 20,7 20,19" \
 -fill '#6b4526' -draw "polygon 5,25 15,16 15,17 5,26" -draw "polygon 9,25 20,15 20,16 9,26" \
 -fill '#3b2414' -draw "rectangle 2,19 5,31" -draw "rectangle 8,19 11,31" \
 -fill '#8a5a30' -draw "rectangle 3,19 4,30" -draw "rectangle 9,19 10,30" \
 -fill '#e2c88e' -draw "rectangle 3,21 4,22" -draw "rectangle 9,21 10,22" \
 -fill '#3b2414' -draw "polygon 0,17 12,5 24,5 12,17" \
 -fill '#d39a58' -draw "polygon 1,17 13,6 23,6 11,17" \
 -fill '#e8b874' -draw "line 13,7 21,7" \
 -fill '#b37840' -draw "line 6,14 14,7" -draw "point 10,13" -draw "point 16,10" \
 -fill '#3b2414' -draw "rectangle 0,18 12,20" \
 -fill '#9a6232' -draw "rectangle 1,18 11,19" \
 -fill '#3b2414' -draw "polygon 12,17 24,5 24,8 12,20" \
 -fill '#7a4a24' -draw "polygon 12,18 23,7 23,8 12,19" \
 art-src/schooldesk.png
magick art-src/schooldesk.png -filter point -resize 400% assets/t-schooldesk.png

# The pupil's laptop (t-laptop-side), turned the same way: the lid stands along the desk's far (left) long edge with
# its screen facing the pupil on the right, the keyboard lies before it. 15x17 sprite px, then 4x.
magick -size 15x17 xc:none +antialias \
 -fill '#2a2420' -draw "polygon 1,15 8,15 14,8 8,8" \
 -fill '#2a2420' -draw "rectangle 1,16 8,16" \
 -fill '#b9b2a6' -draw "polygon 2,15 7,15 13,9 8,9" \
 -fill '#8d867b' -draw "point 5,14" -draw "point 7,13" -draw "point 9,12" -draw "point 7,14" -draw "point 9,13" -draw "point 10,11" \
 -fill '#7d776d' -draw "rectangle 2,16 7,16" \
 -fill '#2a2420' -draw "polygon 0,15 0,6 6,0 8,0 8,8 1,15" \
 -fill '#9c958a' -draw "line 0,7 0,14" -draw "line 1,6 6,1" \
 -fill '#41567a' -draw "polygon 2,13 7,8 7,2 2,7" \
 -fill '#8fb4e0' -draw "line 3,8 6,5" \
 -fill '#6f8fbf' -draw "point 4,10" -draw "point 6,8" \
 art-src/laptop-side.png
magick art-src/laptop-side.png -filter point -resize 400% assets/t-laptop-side.png
