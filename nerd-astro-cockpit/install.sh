#!/bin/sh
# Installs nerd_cockpit.py into Siril's user scripts folder (macOS / Linux). Windows: use install.bat in the repository root.
set -e
if [ "$(uname)" = "Darwin" ]; then
  DEST="$HOME/Library/Application Support/org.siril.Siril/scripts"
else
  DEST="${XDG_DATA_HOME:-$HOME/.local/share}/siril/scripts"
fi
mkdir -p "$DEST"
cp "$(dirname "$0")/nerd_cockpit.py" "$DEST/nerd_cockpit.py"
echo "Installed to: $DEST/nerd_cockpit.py"
echo "In Siril: Scripts -> nerd_cockpit, or in the console: pyscript nerd_cockpit.py"
