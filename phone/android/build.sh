#!/bin/bash
# Builds dist/Karambol-Android.apk for friends and dist/Karambol-Android.aab for Google Play, without Android Studio: bash phone/android/build.sh
# Needs a JDK (17 or newer) and two packages of the Android SDK: build-tools and the platform android-36. JAVA_HOME and ANDROID_HOME tell where;
# without them .build/android is looked through (jdk and sdk).
set -euo pipefail
cd "$(dirname "$0")"
OWN=$(cd ../.. && pwd)/.build/android
for SDK in "${ANDROID_HOME:-}" "$OWN/sdk" "$HOME/Library/Android/sdk"; do [ -d "$SDK/build-tools" ] && [ -f "$SDK/platforms/android-36/android.jar" ] && break; done
[ -z "${JAVA_HOME:-}" ] && [ -d "$OWN/jdk" ] && export JAVA_HOME="$OWN/jdk/Contents/Home"
[ -n "${JAVA_HOME:-}" ] && export PATH="$JAVA_HOME/bin:$PATH"
TOOLS=$(ls -d "$SDK"/build-tools/*/ 2>/dev/null | sort -V | tail -1 || true); KIT=$SDK/platforms/android-36/android.jar
[ -x "$TOOLS/aapt2" ] && [ -f "$KIT" ] || { echo "No Android SDK in ${ANDROID_HOME:-$OWN/sdk}: it needs build-tools and platforms/android-36."; exit 1; }
javac -version >/dev/null 2>&1 || { echo "No JDK: set JAVA_HOME."; exit 1; }
# Android updates an app only if the same key has signed it, so the key and its password stay on this computer.
KEY=${KARAMBOL_KEY:-$HOME/.karambol/android.p12}; WORD=$(dirname "$KEY")/android.pass
if [ -z "${KARAMBOL_KEY_PASS:-}" ] && [ -f "$WORD" ]; then KARAMBOL_KEY_PASS=$(cat "$WORD"); fi
if [ -z "${KARAMBOL_KEY_PASS:-}" ] && [ -f "$KEY" ]; then echo "The key $KEY needs its password: write it into the file $WORD or set KARAMBOL_KEY_PASS."; exit 1; fi
if [ ! -f "$KEY" ]; then
  mkdir -p "$(dirname "$KEY")"
  [ -n "${KARAMBOL_KEY_PASS:-}" ] || { KARAMBOL_KEY_PASS=$(openssl rand -hex 16); (umask 077; echo "$KARAMBOL_KEY_PASS" > "$WORD"); }
  export KARAMBOL_KEY_PASS
  (umask 077; keytool -genkeypair -keystore "$KEY" -storetype PKCS12 -storepass:env KARAMBOL_KEY_PASS -alias karambol -keyalg RSA -keysize 3072 -validity 20000 -dname CN=racer)
  echo "New key $KEY, its password is in $WORD: keep a copy of both. Phones that have the game take a new version only with the same key."
fi
export KARAMBOL_KEY_PASS
# The version of the game is that of the app: 2026-12-31.2 has the number 2026123102, and Android takes no lower one in its place.
VERSION=$(sed -n "s/^export const VERSION = '\(.*\)';$/\1/p" ../../public/shared/version.js); DAY=${VERSION%.*}
[[ $VERSION =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[1-9][0-9]?$ ]] || { echo "Odd VERSION '$VERSION' in public/shared/version.js."; exit 1; }
NAME=$(sed -n "s/^export const NAME = '\([^']*\)'.*/\1/p" ../../public/shared/brand.js)
[[ $NAME =~ ^[^\<\&\"\\]+$ ]] || { echo "No NAME that Android can show in public/shared/brand.js."; exit 1; }
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
mkdir -p "$W/assets" "$W/classes" "$W/gen" "$W/name/values" "$W/aab/base/manifest" "$W/aab/base/dex"
cp -R ../../public "$W/assets/public"
echo "<resources><string name=\"name\" translatable=\"false\">$NAME</string></resources>" > "$W/name/values/name.xml"
"$TOOLS/aapt2" compile --dir res -o "$W/res.zip"
"$TOOLS/aapt2" compile --dir "$W/name" -o "$W/name.zip"
link() { "$TOOLS/aapt2" link "$@" -I "$KIT" --manifest AndroidManifest.xml --version-name "$VERSION" --version-code "$(printf '%s%02d' "${DAY//-/}" "${VERSION##*.}")" -A "$W/assets" "$W/res.zip" "$W/name.zip"; }
link -o "$W/raw.apk" --java "$W/gen"
javac -Xlint:all -encoding UTF-8 --release 17 -cp "$KIT" -d "$W/classes" $(find src "$W/gen" -name '*.java')
"$TOOLS/d8" --release --min-api 30 --lib "$KIT" --output "$W" $(find "$W/classes" -name '*.class')
(cd "$W" && zip -qj raw.apk classes.dex)
"$TOOLS/zipalign" -P 16 -f 4 "$W/raw.apk" "$W/even.apk"
"$TOOLS/apksigner" sign --ks "$KEY" --ks-pass env:KARAMBOL_KEY_PASS --out "$W/done.apk" "$W/even.apk"
"$TOOLS/apksigner" verify --min-sdk-version 30 "$W/done.apk"
# Google Play takes a bundle: the same parts in other places, the tables as protocol buffers, and the bundletool format they follow (1.18.3).
link --proto-format -o "$W/proto.apk"
unzip -q "$W/proto.apk" -d "$W/aab/base"
mv "$W/aab/base/AndroidManifest.xml" "$W/aab/base/manifest/"
cp "$W/classes.dex" "$W/aab/base/dex/"
printf '\x0a\x08\x12\x061.18.3' > "$W/aab/BundleConfig.pb"
(cd "$W/aab" && zip -qrX -D ../done.aab BundleConfig.pb base)
jarsigner -keystore "$KEY" -storepass:env KARAMBOL_KEY_PASS -sigalg SHA256withRSA -digestalg SHA-256 "$W/done.aab" karambol > "$W/sign.log" || { cat "$W/sign.log"; exit 1; }
[[ $(jarsigner -verify "$W/done.aab") == *"jar verified"* ]] || { echo "The bundle is not signed well."; exit 1; }
mkdir -p ../../dist
for end in apk aab; do mv -f "$W/done.$end" "../../dist/Karambol-Android.$end"; ls -lh "../../dist/Karambol-Android.$end" | awk '{print $9, $5}'; done
