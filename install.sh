#!/bin/sh
# Taş Devri Ofisi / Stone Age Office: installs (or updates) the layout and its two mods in one go.
#   one download (a single archive, not 900 files one by one) → copy → herdr-app check
# Usage:
#   sh install.sh                 from a clone of this repo (uses the files next to it, no download)
#   curl -fsSL https://raw.githubusercontent.com/semselim-source/herdr-stoneage-office/main/install.sh | sh
# HERDR_APP_HOME picks another Herdr home (default ~/.config/herdr-app). Mods already there are moved to
# <home>/backups/ first. Your own layouts and settings are not touched.
set -eu
REPO=semselim-source/herdr-stoneage-office
DEST="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
[ -d "$DEST" ] || { echo "Herdr home not found: $DEST (start Herdr once, then run this again)"; exit 1; }

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
HERE=$(cd "$(dirname "$0")" 2>/dev/null && pwd || echo "")
if [ -n "$HERE" ] && [ -f "$HERE/mods/stoneage/main.js" ] && [ -f "$HERE/layouts/stoneage.json" ]; then
  SRC=$HERE
else
  echo "downloading the office (one archive, ~13 MB)..."
  curl -fsSL "https://github.com/$REPO/releases/latest/download/stoneage-office.tar.gz" -o "$TMP/office.tgz" \
    || curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" -o "$TMP/office.tgz"
  tar -xzf "$TMP/office.tgz" -C "$TMP"
  SRC=$(dirname "$(dirname "$(find "$TMP" -path '*/mods/stoneage/main.js' | head -n 1)")")
  SRC=$(dirname "$SRC")
fi
[ -f "$SRC/mods/stoneage/main.js" ] || { echo "archive did not contain mods/stoneage"; exit 1; }

STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$DEST/mods" "$DEST/layouts"
for m in stoneage stoneage-irc; do
  if [ -d "$DEST/mods/$m" ]; then
    mkdir -p "$DEST/backups/stoneage-$STAMP"
    mv "$DEST/mods/$m" "$DEST/backups/stoneage-$STAMP/$m"
  fi
  cp -R "$SRC/mods/$m" "$DEST/mods/$m"
done
cp "$SRC/layouts/stoneage.json" "$DEST/layouts/stoneage.json"
[ -f "$SRC/layouts/stoneage.png" ] && cp "$SRC/layouts/stoneage.png" "$DEST/layouts/stoneage.png"
[ -d "$DEST/backups/stoneage-$STAMP" ] && echo "previous mods kept in $DEST/backups/stoneage-$STAMP"

if command -v herdr-app >/dev/null 2>&1; then
  herdr-app check "$DEST/mods/stoneage" && herdr-app check "$DEST/mods/stoneage-irc"
fi
echo "done: pick \"stoneage\" in Settings → Look (or layout.switch stoneage)"
