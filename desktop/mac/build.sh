#!/usr/bin/env bash
# build.sh <arm64|x86_64> <program with the game> <folder>: puts <folder>/<name>.app together.
# SIGN="Developer ID Application: ..." signs it for other people, NOTARY=<profile of notarytool> has it checked by Apple; otherwise the signature is ad hoc.
set -euo pipefail
cd "$(dirname "$0")"; ARCH=$1 GAME=$2 A="$3/$NAME.app"
rm -rf "$A"; mkdir -p "$A/Contents/MacOS" "$A/Contents/Resources/ru.lproj" "$A/Contents/Resources/en.lproj"
swiftc -O -swift-version 5 -target "$ARCH-apple-macos13.0" main.swift -o "$A/Contents/MacOS/$NAME"
cp "$GAME" "$A/Contents/MacOS/server"; chmod 755 "$A/Contents/MacOS/server"
# 2026-12-31.5: Apple takes three numbers for the version and one that grows for the build, as phone/android/build.sh has it.
DAY=${VERSION%.*}
sed -e "s/@NAME@/$NAME/g" -e "s/@SHORT@/${DAY//-/.}/" -e "s/@BUILD@/$(printf '%s%02d' "${DAY//-/}" "${VERSION##*.}")/" Info.plist > "$A/Contents/Info.plist"
echo '"NSLocalNetworkUsageDescription" = "Friends in the same network join your race.";' > "$A/Contents/Resources/en.lproj/InfoPlist.strings"
echo '"NSLocalNetworkUsageDescription" = "Друзья в той же сети входят в вашу гонку.";' > "$A/Contents/Resources/ru.lproj/InfoPlist.strings"
cp ../icons/icon.icns "$A/Contents/Resources/"
# From the inside out, never --deep. Without the right to compile at run time the program would make its sounds thirty times slower.
S=${SIGN:--}; [ "$S" = - ] && T=--timestamp=none || T=--timestamp
codesign --force "$T" --options runtime --entitlements server.entitlements -i io.github.doossee.racer.server -s "$S" "$A/Contents/MacOS/server"
codesign --force "$T" --options runtime -s "$S" "$A"
codesign --verify --strict --deep "$A"
if [ -n "${SIGN:-}" ] && [ -n "${NOTARY:-}" ]; then
  ditto -c -k --keepParent "$A" "$3/up.zip"
  xcrun notarytool submit "$3/up.zip" --keychain-profile "$NOTARY" --wait
  # Fails when Apple has refused: then `xcrun notarytool log <id> --keychain-profile ...` tells why.
  xcrun stapler staple "$A"; rm "$3/up.zip"
fi
