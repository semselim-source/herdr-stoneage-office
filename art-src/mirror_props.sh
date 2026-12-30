#!/bin/bash
# Mirrored ("-l") copies of the props a mirrored desk uses (main.js `mirrored(i)`): the desks and the seat.
# Run after build_props.py. Sizes come from the unmirrored names (art.js still() falls back to them).
set -eu
A="${STONEAGE_MOD:-${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/stoneage}/assets"
for n in desk-ang-a desk-ang-b desk-side-a desk-side-b t-seat rug-red rug-rust; do
  [ -f "$A/$n.png" ] && magick "$A/$n.png" -flop "$A/$n-l.png"
done
echo ok
