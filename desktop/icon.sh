#!/usr/bin/env bash
# Draws the icons of all systems from icon.svg into desktop/icons. build.sh calls it when icon.svg is newer; needs a Mac with Xcode's tools.
set -euo pipefail
cd "$(dirname "$0")"; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; mkdir -p icons
swift icon.swift icon.svg "$W"
iconutil -c icns "$W/icon.iconset" -o icons/icon.icns
mv -f "$W/icon.ico" "$W/icon.png" icons/
