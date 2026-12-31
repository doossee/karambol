#!/usr/bin/env bash
# Builds the game for all systems into dist/, each with everything inside. SIGN and NOTARY sign the Mac app for other people, see desktop/mac/build.sh.
set -euo pipefail
cd "$(dirname "$0")"
bun() { $CALM node_modules/.bin/bun "$@"; }
CALM=; command -v taskpolicy >/dev/null && CALM='taskpolicy -b'
export NAME VERSION
NAME=$(node -e "import('./public/shared/brand.js').then(b => console.log(b.NAME))")
VERSION=$(node -e "import('./public/shared/version.js').then(v => console.log(v.VERSION))")
case $NAME in ''|*[\&/\\\"\'\`\$\<\>:\|?*%]*) echo "NAME '$NAME' in public/shared/brand.js has a sign that a file or a script cannot take."; exit 1;; esac
[[ $VERSION =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[1-9][0-9]?$ ]] || { echo "Odd VERSION '$VERSION' in public/shared/version.js."; exit 1; }
MAC=; if [ "$(uname)" = Darwin ]; then xcrun --find swiftc >/dev/null 2>&1 && MAC=1 || echo "No Xcode tools: the Mac app is skipped. They come with: xcode-select --install"; fi
if [ -n "$MAC" ] && [ desktop/icon.svg -nt desktop/icons/icon.png ]; then bash desktop/icon.sh; fi

O=.build/out; rm -rf "$O"; mkdir -p "$O" dist; touch .build/start
node desktop/embed.js
# bun's own program for Windows gets the icon and the version before the game goes in; bun fetches it when it builds for Windows for the first time.
BASE="$(bun pm cache 2>/dev/null)/bun-windows-x64-v$(bun --version)"
[ -f "$BASE" ] || { echo 0 > "$O/nothing.js"; bun build "$O/nothing.js" --compile --target=bun-windows-x64 --outfile "$O/nothing.exe" >/dev/null; }
WIN="${VERSION//-/.}"
node desktop/windows/resources.js "$BASE" "$O/base.exe" desktop/icons/icon.ico "$NAME" "$WIN"

make() { bun build .build/main.js ./smith.js --compile --no-compile-autoload-dotenv --no-compile-autoload-bunfig --target="bun-$1" --outfile "$O/$2" "${@:3}"; }
pids=()
make windows-x64 "windows/$NAME.exe" --compile-executable-path="$O/base.exe" --windows-hide-console & pids+=($!)
make linux-x64 "linux/$NAME/$NAME" & pids+=($!)
if [ -n "$MAC" ]; then
  make darwin-arm64 server-arm64 --trim & pids+=($!)
  make darwin-x64 server-x86_64 --trim & pids+=($!)
fi
for p in "${pids[@]}"; do wait "$p"; done

(cd "$O/windows" && zip -q "../$NAME-Windows.zip" "$NAME.exe")
cp desktop/icons/icon.png "$O/linux/$NAME/"
sed "s/@NAME@/$NAME/g" desktop/linux/install.sh > "$O/linux/$NAME/install.sh"
chmod +x "$O/linux/$NAME/$NAME" "$O/linux/$NAME/install.sh"
# The archive names no user of this computer.
tar --version | grep -q bsdtar && OWNER='--uid 0 --gid 0 --uname root --gname root' || OWNER='--owner=root:0 --group=root:0'
COPYFILE_DISABLE=1 tar $OWNER -czf "$O/$NAME-Linux.tar.gz" -C "$O/linux" "$NAME"
if [ -n "$MAC" ]; then
  for a in arm64:AppleSilicon x86_64:Intel; do
    mkdir "$O/${a%:*}"; bash desktop/mac/build.sh "${a%:*}" "$PWD/$O/server-${a%:*}" "$PWD/$O/${a%:*}"
    ditto -c -k --norsrc --noextattr --keepParent "$O/${a%:*}/$NAME.app" "$O/$NAME-Mac-${a#*:}.zip"
  done
fi

# Moved at the end, so a copy that is running now keeps working.
mv -f "$O/$NAME"-* dist/
if [ -n "$MAC" ]; then
  if [ -d "dist/$NAME.app" ]; then mv "dist/$NAME.app" "$O/old.app"; fi
  mv "$O/$(uname -m)/$NAME.app" dist/
fi
rm -rf "$O"
# The app for Android goes along where its tools are, see phone/android/build.sh.
if [ -d .build/android/sdk ] || [ -n "${ANDROID_HOME:-}" ]; then bash phone/android/build.sh; else echo 'No Android SDK: dist/Karambol-Android.apk and .aab were not built anew.'; fi
ls -lh dist
OLD=$(find dist -mindepth 1 -maxdepth 1 ! -newer .build/start ! -name '.*')
[ -z "$OLD" ] || printf 'Not from this build, do not hand out by mistake:\n%s\n' "$OLD"
