#!/bin/sh
# Nerd Astro - installs all plugins into Siril's user scripts folder (macOS / Linux).
# Usage: sh install.sh            (all plugins)
#        sh install.sh cockpit    (only plugins whose folder name contains "cockpit")
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "$(uname)" = "Darwin" ]; then
  DEST="$HOME/Library/Application Support/org.siril.Siril/scripts"
else
  DEST="${XDG_DATA_HOME:-$HOME/.local/share}/siril/scripts"
fi
mkdir -p "$DEST"
n=0
for dir in "$HERE"/nerd-astro-*/; do
  case "$dir" in *"$1"*) ;; *) continue ;; esac
  for f in "$dir"*.py; do
    [ -f "$f" ] || continue
    cp "$f" "$DEST/"
    echo "  installed $(basename "$f")"
    n=$((n + 1))
  done
done
echo "Nerd Astro: $n plugin(s) installed to: $DEST"
echo "In Siril: Scripts -> Reload scripts. If the plugins do not show up, add this folder in"
echo "Preferences -> Scripts -> Script storage directories."
