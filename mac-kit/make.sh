#!/bin/bash
# 在這台 Mac 上組出「桌面小工具」：用原版 Electron 當外殼、放進小工具的內容、當場簽章，
# 確認繪圖加速真的有起來，才換掉「應用程式」裡的那一份。設定、排軸和模型都不會動到。
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
HERE="$(cd "$(dirname "$0")" && pwd)"
NAME=DesktopTools
ID=tw.soyofon.desktop-tools
OLD=/Applications/桌面小工具.app
VERSION=0.14.2
OUR="/Applications/$NAME.app"
ARCH=$([ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ] && echo arm64 || echo x64)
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

shell() { # 來源app 目的app 程式名稱 識別碼 → 改名、改識別碼，還沒簽章
  local n="$3" h old new p="$2/Contents/Info.plist"
  mkdir -p "$(dirname "$2")" && ditto "$1" "$2" || return 1
  [ "$n" = Electron ] || mv "$2/Contents/MacOS/Electron" "$2/Contents/MacOS/$n"
  plutil -replace CFBundleExecutable -string "$n" "$p"; plutil -replace CFBundleName -string "$n" "$p"
  plutil -replace CFBundleIdentifier -string "$4" "$p"; plutil -replace LSUIElement -bool true "$p"
  for h in "" " (GPU)" " (Renderer)" " (Plugin)"; do
    old="Electron Helper$h"; new="$n Helper$h"
    [ "$old" = "$new" ] && continue
    mv "$2/Contents/Frameworks/$old.app/Contents/MacOS/$old" "$2/Contents/Frameworks/$old.app/Contents/MacOS/$new"
    plutil -replace CFBundleExecutable -string "$new" "$2/Contents/Frameworks/$old.app/Contents/Info.plist"
    plutil -replace CFBundleName -string "$new" "$2/Contents/Frameworks/$old.app/Contents/Info.plist"
    mv "$2/Contents/Frameworks/$old.app" "$2/Contents/Frameworks/$new.app"
  done
}
sign() { xattr -cr "$1"; codesign --force --deep -s - "$1" >/dev/null 2>&1 && codesign --verify --deep --strict "$1" 2>/dev/null; }

build() { # 版本 識別碼 → $APP，路徑和名稱全用英文
  local p
  APP="$T/make-$1-$2/$NAME.app"; p="$APP/Contents/Info.plist"
  shell "$T/$1/Electron.app" "$APP" "$NAME" "$2" || return 1
  plutil -replace CFBundleDisplayName -string 桌面小工具 "$p"
  plutil -replace CFBundleShortVersionString -string "$VERSION" "$p"; plutil -replace CFBundleVersion -string "$VERSION" "$p"
  plutil -replace CFBundleIconFile -string icon.icns "$p"
  plutil -replace LSApplicationCategoryType -string public.app-category.utilities "$p"
  plutil -remove ElectronAsarIntegrity "$p" >/dev/null 2>&1
  rm -f "$APP/Contents/Resources/default_app.asar" "$APP/Contents/Resources/electron.icns"
  cp "$HERE/app.asar" "$HERE/icon.icns" "$APP/Contents/Resources/"
  sign "$APP"
}

look() { # app 秒數 [參數…] → STATE：看繪圖行程在不在、有沒有被關掉
  local a="$1" s="$2" x pid line; shift 2
  x="$a/Contents/MacOS/$(ls "$a/Contents/MacOS" | head -1)"
  "$x" --enable-logging=stderr "$@" </dev/null >"$T/log" 2>&1 &
  pid=$!; disown
  sleep "$s"
  line=$(ps -axo command | grep -F "$a/" | grep -- "--type=gpu-process" | grep -v grep | tail -1)
  WHY=""
  if ! kill -0 $pid 2>/dev/null; then STATE=沒開起來; WHY="$(grep -avE "^ *$" "$T/log" | cut -c1-240 | tail -4)"
  elif [[ "$line" == *use-gl=disabled* ]] || grep -q "EGL display types failed" "$T/log"; then
    STATE=壞; WHY="$(grep -aiE "angle|metal|egl|dylib" "$T/log" | grep -avE "EGL display types failed|GLDisplayEGL::Initialize" | sed 's/^\[[^]]*\] *//' | sort -u | cut -c1-240 | head -3)"
  elif [ -z "$line" ]; then STATE=沒看到繪圖行程
  else STATE=好; WHY="$(grep -ao 'STATUS.*' "$T/log" | head -1 | cut -c8-)"; fi
  kill $pid 2>/dev/null; sleep 2; pkill -9 -f "$a/Contents" 2>/dev/null; sleep 1
}
report() { say "$STATE $1${WHY:+ ｜ $WHY}"; }
mini() { # 說明 app [參數…]：只用原版內容，看外殼本身。以網頁裡真的拿到 WebGL 為準
  local n="$1" a="$2" r; shift 2
  export DATA="$T/data-$RANDOM"; look "$a" 8 "$@" "$HERE/mini"; unset DATA
  r="$(grep -ao 'STATUS.*' "$T/log" | head -1 | cut -c8-)"
  if [ "$r" = none ]; then STATE=壞; elif [ -n "$r" ]; then STATE=好; WHY="$r"; fi
  report "$n"
}

install() { # app
  local was="" to="$OUR" had=""
  [ -d "$OUR" ] && had=1
  # 舊的先移開，新的放好才刪；放不進去就還原
  for was in "$OLD" "$OUR"; do [ -d "$was" ] && { rm -rf "$was.old"; mv "$was" "$was.old" 2>/dev/null; }; done
  if ! ditto "$1" "$to" 2>/dev/null; then
    # 沒能移開的就是原本那份，不能刪
    { [ -d "$OUR.old" ] || [ -z "$had" ]; } && rm -rf "$to" 2>/dev/null
    for was in "$OLD" "$OUR"; do [ -d "$was.old" ] && mv "$was.old" "$was"; done
    to="$HOME/Applications/$NAME.app"; mkdir -p "$HOME/Applications"; rm -rf "$to"; ditto "$1" "$to" || return 1
  else rm -rf "$OLD.old" "$OUR.old" 2>/dev/null; fi
  WHERE="$to"
}

[ -f "$HERE/app.asar" ] || { echo "套件不完整，請重新下載。"; exit 1; }
say "macOS $(sw_vers -productVersion) $(sysctl -n machdep.cpu.brand_string)，小工具 ${VERSION}，第二版套件$([ "$(sysctl -n sysctl.proc_translated 2>/dev/null)" = 1 ] && echo '，終端機在 Intel 模式')"
echo "會有視窗自己開關十次左右，不用理會。"
pkill -f "桌面小工具.app/Contents/MacOS" 2>/dev/null; pkill -f "$NAME.app/Contents/MacOS" 2>/dev/null; sleep 2

say "== 對照組"
FIRST="44.13.3"
if get 44.13.3; then
  E="$T/44.13.3/Electron.app"
  mini "原版 44.13.3" "$E"; stock="$STATE"
  shell "$E" "$T/zh/桌面小工具.app" Electron com.github.Electron; sign "$T/zh/桌面小工具.app"; mini "原版，放在中文路徑" "$T/zh/桌面小工具.app"
  shell "$E" "$T/id/$NAME.app" "$NAME" "$ID"; sign "$T/id/$NAME.app"; mini "原版，用小工具的名稱和識別碼" "$T/id/$NAME.app"
  if [ "$stock" != 好 ]; then
    # 留下原版自己說的原因，再換幾種啟動方式
    mini "原版，詳細紀錄" "$E" --v=1
    grep -aiE "ERROR|FATAL|angle|metal|exit_code" "$T/log" | sed 's/^\[[^]]*\] *//' | sort | uniq -c | sort -rn | cut -c1-230 | head -12 >"$T/why"
    while IFS= read -r l; do say "  $l"; done <"$T/why"
    mini "原版，繪圖放在主程式裡" "$E" --in-process-gpu
    mini "原版，指定 Metal" "$E" --use-gl=angle --use-angle=metal
    mini "原版，不用沙箱" "$E" --no-sandbox --disable-gpu-sandbox
    # desktop-tools 專案用的版本
    if get 44.4.5; then mini "原版 44.4.5" "$T/44.4.5/Electron.app"; [ "$STATE" = 好 ] && FIRST="44.4.5"; fi
  fi
fi

say "== 小工具（全英文路徑）"
attempt() { # 版本 識別碼 說明
  get "$1" || return 1
  build "$1" "$2" || { say "組不起來：$3"; return 1; }
  look "$APP" 12; report "$3"
  [ "$STATE" = 好 ] || return 1
  install "$APP" || { say "放不進應用程式資料夾"; finish "結果已複製，請貼回對話。" 1; }
  say "已安裝：$WHERE"
  open "$WHERE"
  finish "完成，小工具已經打開（在「應用程式」裡叫 DesktopTools），去看看模型有沒有出來。上面的結果已複製，請貼回對話。" 0
}
attempt "$FIRST" "$ID" "Electron $FIRST"
attempt "$FIRST" "$ID.mac" "Electron ${FIRST}，換識別碼"
# 只用來找原因：全新的設定資料夾
if [ -d "$APP" ]; then mkdir -p "$T/home/Library/Application Support"; CFFIXED_USER_HOME="$T/home" HOME="$T/home" look "$APP" 12; report "全新的設定（只測試）"; fi
finish "每一種都開不起繪圖加速，原本的程式沒有動。結果已複製，請貼回對話。" 1
