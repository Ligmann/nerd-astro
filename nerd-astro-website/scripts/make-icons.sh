#!/bin/sh
# Rebuilds the PWA icons in public/icons/ from scripts/pwa-icons/*.svg (needs rsvg-convert: brew install librsvg).
set -e
cd "$(dirname "$0")/.."
S=scripts/pwa-icons O=public/icons
rsvg-convert -w 192 -h 192 $S/icon.svg -o $O/icon-192.png
rsvg-convert -w 512 -h 512 $S/icon.svg -o $O/icon-512.png
rsvg-convert -w 192 -h 192 $S/maskable.svg -o $O/maskable-192.png
rsvg-convert -w 512 -h 512 $S/maskable.svg -o $O/maskable-512.png
rsvg-convert -w 180 -h 180 $S/apple.svg -o $O/apple-touch-icon.png
rsvg-convert -w 96 -h 96 $S/badge.svg -o $O/badge-96.png
echo "icons written to $O"
