#!/bin/sh
# Installs nerd_hotpixels.py into Siril's user scripts folder (macOS / Linux). Windows: use install.bat in the repository root.
set -e
if [ "$(uname)" = "Darwin" ]; then
  DEST="$HOME/Library/Application Support/org.siril.Siril/scripts"
else
  DEST="${XDG_DATA_HOME:-$HOME/.local/share}/siril/scripts"
fi
mkdir -p "$DEST"
cp "$(dirname "$0")/nerd_hotpixels.py" "$DEST/nerd_hotpixels.py"
echo "Installed to: $DEST/nerd_hotpixels.py"
echo "In Siril: Scripts -> nerd_hotpixels, or in the console: pyscript nerd_hotpixels.py -run"
