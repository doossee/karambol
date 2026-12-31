#!/bin/bash
# The last step of Xcode before it signs: writes the name and the version of the game into the finished app, both from public/shared.
set -euo pipefail
cd "$(dirname "$0")/../../public/shared"
NAME=$(sed -n "s/^export const NAME = '\([^']*\)'.*/\1/p" brand.js); VERSION=$(sed -n "s/^export const VERSION = '\(.*\)';$/\1/p" version.js)
[ -n "$NAME" ] || { echo "error: No NAME in public/shared/brand.js."; exit 1; }
[[ $VERSION =~ ^([0-9]{4})-([0-9]{2})-([0-9]{2})\.([1-9][0-9]?)$ ]] || { echo "error: Odd VERSION '$VERSION' in public/shared/version.js."; exit 1; }
Y=${BASH_REMATCH[1]} M=${BASH_REMATCH[2]} D=${BASH_REMATCH[3]} N=${BASH_REMATCH[4]} PLIST=$TARGET_BUILD_DIR/$INFOPLIST_PATH
# The App Store takes three numbers, each version higher than the last: 2026-12-31.5 is 2026.1231.5 there, its build 2026123105 as on Android.
plutil -replace CFBundleShortVersionString -string "$Y.$((10#$M$D)).$N" "$PLIST"
plutil -replace CFBundleVersion -string "$Y$M$D$(printf %02d "$N")" "$PLIST"
plutil -replace CFBundleDisplayName -string "$NAME" "$PLIST"
plutil -replace CFBundleName -string "$NAME" "$PLIST"
