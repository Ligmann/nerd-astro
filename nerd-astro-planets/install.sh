#!/bin/sh
# Installs nerd_planets.py into Siril's user scripts folder (macOS / Linux). Windows: use install.bat in the repository root.
set -e
if [ "$(uname)" = "Darwin" ]; then
  DEST="$HOME/Library/Application Support/org.siril.Siril/scripts"
else
  DEST="${XDG_DATA_HOME:-$HOME/.local/share}/siril/scripts"
fi
mkdir -p "$DEST"
cp "$(dirname "$0")/nerd_planets.py" "$DEST/nerd_planets.py"
echo "Installed to: $DEST/nerd_planets.py"
echo "In Siril: Scripts -> nerd_planets, or in the console: pyscript nerd_planets.py -stack"
