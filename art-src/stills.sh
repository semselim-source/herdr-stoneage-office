#!/bin/bash
# First frame of every animated WebP sprite → assets/still/<name>.png (what art.js draws under reduced motion).
# Run after adding or changing animations. ("${f}[0]": in zsh "$f[0]" would be an array subscript.)
set -eu
cd "${STONEAGE_MOD:-${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/stoneage}/assets"; mkdir -p still
n=0; for f in *.webp; do b=${f%.webp}; case "$b" in w-window-[0-7]*) continue;; esac;   # (the window views are still pictures stored as WebP)
  if [ ! still/$b.png -nt "$f" ]; then magick "${f}[0]" still/$b.png; n=$((n+1)); fi; done
for p in still/*.png; do b=$(basename "$p" .png); [ -f "$b.webp" ] || rm -f "$p"; done
echo "stills: $n made, $(ls still | wc -l | tr -d ' ') total"
