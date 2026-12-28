#!/bin/bash
# 在這台 Mac 上組出「桌面小工具」：用原版 Electron 當外殼、放進小工具的內容、當場簽章，
# 確認繪圖加速真的有起來，才換掉「應用程式」裡的那一份。設定、排軸和模型都不會動到。
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
HERE="$(cd "$(dirname "$0")" && pwd)"
NAME=桌面小工具
VERSION=0.14.2
OUR="/Applications/$NAME.app"
ARCH=$([ "$(uname -m)" = arm64 ] && echo arm64 || echo x64)
T=$(mktemp -d /tmp/desktop-tools-make.XXXXXX) || exit 1
trap 'rm -rf "$T"' EXIT
OUT="$T/out.txt"
say() { echo "$1" | tee -a "$OUT"; }
finish() { pbcopy <"$OUT" 2>/dev/null; echo; echo "$1"; exit "$2"; }

get() { # 版本 → $T/版本/Electron.app
  [ -d "$T/$1/Electron.app" ] && return 0
  echo "下載原版 Electron ${1}（約 110 MB）…"
  local z="electron-v$1-darwin-$ARCH.zip" u="https://github.com/electron/electron/releases/download/v$1"
  curl -fL --progress-bar -o "$T/$z" "$u/$z" && curl -fsL -o "$T/sums" "$u/SHASUMS256.txt" || { say "下載失敗：Electron $1"; return 1; }
  # 和官方公布的檢查碼核對
  [ "$(shasum -a 256 "$T/$z" | cut -d' ' -f1)" = "$(grep -F "*$z" "$T/sums" | cut -d' ' -f1)" ] || { say "檢查碼不符：Electron $1"; return 1; }
  mkdir -p "$T/$1" && ditto -xk "$T/$z" "$T/$1" && rm -f "$T/$z"
}

build() { # 版本 程式名稱 → $APP
  local n="$2" h old new p
  APP="$T/build-$1-$2/$NAME.app"
  mkdir -p "$(dirname "$APP")" && ditto "$T/$1/Electron.app" "$APP" || return 1
  p="$APP/Contents/Info.plist"
  mv "$APP/Contents/MacOS/Electron" "$APP/Contents/MacOS/$n"
  set_() { plutil -replace "$1" "$2" "$3" "$p"; }
  set_ CFBundleExecutable -string "$n"; set_ CFBundleName -string "$n"; set_ CFBundleDisplayName -string "$NAME"
  set_ CFBundleIdentifier -string tw.soyofon.desktop-tools
  set_ CFBundleShortVersionString -string "$VERSION"; set_ CFBundleVersion -string "$VERSION"
  set_ CFBundleIconFile -string icon.icns; set_ LSUIElement -bool true
  set_ LSApplicationCategoryType -string public.app-category.utilities
  for h in "" " (GPU)" " (Renderer)" " (Plugin)"; do
    old="Electron Helper$h"; new="$n Helper$h"
    mv "$APP/Contents/Frameworks/$old.app/Contents/MacOS/$old" "$APP/Contents/Frameworks/$old.app/Contents/MacOS/$new"
    plutil -replace CFBundleExecutable -string "$new" "$APP/Contents/Frameworks/$old.app/Contents/Info.plist"
    plutil -replace CFBundleName -string "$new" "$APP/Contents/Frameworks/$old.app/Contents/Info.plist"
    mv "$APP/Contents/Frameworks/$old.app" "$APP/Contents/Frameworks/$new.app"
  done
  plutil -remove ElectronAsarIntegrity "$p" 2>/dev/null
  rm -f "$APP/Contents/Resources/default_app.asar" "$APP/Contents/Resources/electron.icns"
  cp "$HERE/app.asar" "$HERE/icon.icns" "$APP/Contents/Resources/"
  xattr -cr "$APP"
  codesign --force --deep -s - "$APP" >/dev/null 2>&1 && codesign --verify --deep --strict "$APP" 2>/dev/null
}

look() { # app → STATE：打開 12 秒，看繪圖行程在不在、有沒有被關掉
  local x pid line
  x="$1/Contents/MacOS/$(ls "$1/Contents/MacOS" | head -1)"
  "$x" --enable-logging=stderr </dev/null >"$T/log" 2>&1 &
  pid=$!; disown
  sleep 12
  line=$(ps -axo command | grep -F "$1/" | grep -- "--type=gpu-process" | grep -v grep | tail -1)
  if ! kill -0 $pid 2>/dev/null; then STATE=沒開起來; WHY="$(grep -avE "^ *$" "$T/log" | cut -c1-240 | tail -4)"
  elif [[ "$line" == *use-gl=disabled* ]] || grep -q "EGL display types failed" "$T/log"; then STATE=壞
  elif [ -z "$line" ]; then STATE=沒看到繪圖行程
  else STATE=好; fi
  kill $pid 2>/dev/null; sleep 2; pkill -9 -f "$1/Contents" 2>/dev/null; sleep 1
}

install() { # app
  local old="/Applications/$NAME-舊版.app" to="$OUR"
  rm -rf "$old" 2>/dev/null
  if [ -d "$OUR" ] && ! mv "$OUR" "$old" 2>/dev/null; then to="$HOME/Applications/$NAME.app"; mkdir -p "$HOME/Applications"; rm -rf "$to"; fi
  if ! ditto "$1" "$to"; then [ -d "$old" ] && rm -rf "$OUR" && mv "$old" "$OUR"; return 1; fi
  rm -rf "$old" 2>/dev/null
  WHERE="$to"
}

[ -f "$HERE/app.asar" ] || { echo "套件不完整，請重新下載。"; exit 1; }
say "macOS $(sw_vers -productVersion) $(sysctl -n machdep.cpu.brand_string)，小工具 $VERSION"
echo "會有視窗自己開關幾次，不用理會。"
pkill -f "$NAME.app/Contents/MacOS" 2>/dev/null && sleep 2
IFS='|' read -r -a tries <<<"${TRY:-45.8.2 $NAME|44.13.3 $NAME|44.13.3 DesktopTools}"
for t in "${tries[@]}"; do
  v="${t%% *}"; n="${t#* }"
  get "$v" || continue
  if ! build "$v" "$n"; then say "組不起來：Electron ${v}（${n}）"; continue; fi
  look "$APP"; say "$STATE Electron ${v}（${n}）"
  [ "$STATE" = 沒開起來 ] && say "$WHY"
  [ "$STATE" = 好 ] || continue
  install "$APP" || { say "放不進應用程式資料夾"; finish "沒有換掉原本的。結果已複製，請貼回對話。" 1; }
  say "已安裝：$WHERE"
  open "$WHERE"
  finish "完成，小工具已經打開，去看看模型有沒有出來。上面的結果已複製，請貼回對話。" 0
done
finish "每一種都開不起繪圖加速，原本的程式沒有動。結果已複製，請貼回對話。" 1
