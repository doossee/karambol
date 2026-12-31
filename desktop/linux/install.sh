#!/bin/sh
# Puts the game into the menu of programs. The folder may lie anywhere; after moving it, start this once more.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
menu=${XDG_DATA_HOME:-$HOME/.local/share}/applications
mkdir -p "$menu"
# A menu entry reads \ " ` $ and % in a path as signs of its own.
exec=$(printf %s "$here/@NAME@" | sed -e 's/\\/\\\\\\\\/g' -e 's/["`$]/\\\\&/g' -e 's/%/%%/g')
icon=$(printf %s "$here/icon.png" | sed 's/\\/\\\\/g')
chmod +x "$here/@NAME@"
cat > "$menu/io.github.doossee.racer.desktop" <<END
[Desktop Entry]
Type=Application
Name=@NAME@
Comment=Combat racing with friends
Comment[ru]=Боевые гонки с друзьями
Exec="$exec"
Icon=$icon
Terminal=false
Categories=Game;
StartupWMClass=io.github.doossee.racer
END
update-desktop-database "$menu" 2>/dev/null || true
case ${LC_ALL:-${LC_MESSAGES:-${LANG:-}}} in
  ru*) echo "Готово: @NAME@ теперь в меню программ." ;;
  *) echo "Done: @NAME@ is in the menu of programs now." ;;
esac
