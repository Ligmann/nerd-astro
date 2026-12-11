#!/bin/sh
# Installs claude.py into Siril's user scripts folder (macOS / Linux). Windows: use install.bat in the repository root.
set -e
if [ "$(uname)" = "Darwin" ]; then
  DEST="$HOME/Library/Application Support/org.siril.Siril/scripts"
else
  DEST="${XDG_DATA_HOME:-$HOME/.local/share}/siril/scripts"
fi
mkdir -p "$DEST"
cp "$(dirname "$0")/claude.py" "$DEST/claude.py"
echo "Installed to: $DEST/claude.py"
echo "In Siril: Scripts menu -> claude, or in the console: pyscript claude.py <question>"
