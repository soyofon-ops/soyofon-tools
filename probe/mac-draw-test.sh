#!/bin/bash
# 找出桌面小工具在這台 Mac 上開不起繪圖加速的原因。
# 只在暫存資料夾裡工作：下載一份原版 Electron（約 110 MB），做幾個不同的複本，各打開幾秒，看繪圖加速有沒有起來。做完全部刪掉。
OUR="/Applications/桌面小工具.app"
V=45.8.2
T=$(mktemp -d /tmp/draw-test.XXXXXX)
trap 'rm -rf "$T"' EXIT
OUT="$T/out.txt"
say() { echo "$1" | tee -a "$OUT"; }

# 打開一個程式，看它的繪圖行程：在、而且沒被關掉，才算好
try() { # 名稱 等幾秒 app路徑 指令…
  local name="$1" wait="$2" app="$3"; shift 3
  "$@" </dev/null >"$T/log" 2>&1 &
  local pid=$! line state
  disown
  sleep "$wait"
  line=$(ps -axo command | grep -F "$app/" | grep -- "--type=gpu-process" | grep -v grep | tail -1)
  if ! kill -0 $pid 2>/dev/null; then state="沒開起來"
  elif [[ "$line" == *use-gl=disabled* ]] || grep -q "EGL display types failed" "$T/log"; then state="壞"
  elif [ -z "$line" ]; then state="還沒跑到"
  else state="好"; fi
  say "$state $name$(grep -ao 'STATUS.*' "$T/log" | head -1 | sed 's/STATUS/ ｜/')"
  kill $pid 2>/dev/null; sleep 2; pkill -9 -f "$app/Contents" 2>/dev/null; sleep 1
}
# 把一份原版改名：主程式和四個輔助程式
rename() { # app 新名稱
  local app="$1" n="$2" h old new
  mv "$app/Contents/MacOS/Electron" "$app/Contents/MacOS/$n"
  plutil -replace CFBundleExecutable -string "$n" "$app/Contents/Info.plist"
  plutil -replace CFBundleName -string "$n" "$app/Contents/Info.plist"
  for h in "" " (GPU)" " (Renderer)" " (Plugin)"; do
    old="Electron Helper$h"; new="$n Helper$h"
    mv "$app/Contents/Frameworks/$old.app/Contents/MacOS/$old" "$app/Contents/Frameworks/$old.app/Contents/MacOS/$new"
    plutil -replace CFBundleExecutable -string "$new" "$app/Contents/Frameworks/$old.app/Contents/Info.plist"
    mv "$app/Contents/Frameworks/$old.app" "$app/Contents/Frameworks/$new.app"
  done
}
sign() { codesign --force --deep -s - "$1" >/dev/null 2>&1; }

[ -d "$OUR" ] || { echo "找不到 $OUR"; exit 1; }
pkill -f "$OUR/Contents/MacOS" 2>/dev/null && sleep 2
say "macOS $(sw_vers -productVersion) $(sysctl -n machdep.cpu.brand_string)，小工具 $(defaults read "$OUR/Contents/Info" CFBundleShortVersionString)"
say "$(codesign -dv "$OUR" 2>&1 | grep -E 'flags|TeamId' | cut -c1-90 | tr '\n' ' ')"
echo "下載原版 Electron…"
curl -fL --progress-bar -o "$T/e.zip" "https://github.com/electron/electron/releases/download/v$V/electron-v$V-darwin-arm64.zip" || { echo "下載失敗"; exit 1; }
ditto -xk "$T/e.zip" "$T/e"
mkdir "$T/mini"
echo '{"name":"mini","main":"main.js"}' >"$T/mini/package.json"
cat >"$T/mini/main.js" <<'J'
const { app, BrowserWindow } = require('electron');
app.setPath('userData', process.env.DATA);
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 300, height: 200, show: false });
  await w.loadURL('about:blank');
  const r = await w.webContents.executeJavaScript("(()=>{const g=document.createElement('canvas').getContext('webgl2');const e=g&&g.getExtension('WEBGL_debug_renderer_info');return g?String(g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)).slice(0,60):'none'})()");
  console.log('STATUS webgl ' + app.getGPUFeatureStatus().webgl + ' ' + r);
});
J
stock() { # 名稱 app 主程式名
  export DATA="$T/data$RANDOM"; try "$1" 9 "$2" "$2/Contents/MacOS/$3" --enable-logging=stderr "$T/mini"
}
echo "開始，約兩分鐘。會有視窗自己開關，不用理會。"
stock "1 原版 Electron" "$T/e/Electron.app" Electron
ditto "$T/e/Electron.app" "$T/b.app"; sign "$T/b.app"; stock "2 原版，重新簽章" "$T/b.app" Electron
ditto "$T/e/Electron.app" "$T/c.app"; rename "$T/c.app" "DeskTools"; sign "$T/c.app"; stock "3 原版，改英文名" "$T/c.app" DeskTools
ditto "$T/e/Electron.app" "$T/d.app"; rename "$T/d.app" "桌面小工具"; sign "$T/d.app"; stock "4 原版，改中文名" "$T/d.app" "桌面小工具"
B=桌面小工具
try "5 小工具，原樣" 9 "$OUR" "$OUR/Contents/MacOS/$B" --enable-logging=stderr
ditto "$OUR" "$T/f.app"; sign "$T/f.app"; try "6 小工具，在這台重新簽章" 9 "$T/f.app" "$T/f.app/Contents/MacOS/$B" --enable-logging=stderr
ditto --arch arm64 "$OUR" "$T/g.app"; sign "$T/g.app"; try "7 小工具，只留 Apple 晶片" 9 "$T/g.app" "$T/g.app/Contents/MacOS/$B" --enable-logging=stderr
ditto "$OUR" "$T/h.app"; plutil -replace CFBundleIdentifier -string tw.soyofon.test "$T/h.app/Contents/Info.plist"; sign "$T/h.app"; try "8 小工具，換識別碼" 9 "$T/h.app" "$T/h.app/Contents/MacOS/$B" --enable-logging=stderr
try "9 小工具，關掉驅動程式修正" 9 "$OUR" "$OUR/Contents/MacOS/$B" --enable-logging=stderr --disable-gpu-driver-bug-workarounds
try "10 小工具，Intel 模式" 45 "$OUR" arch -x86_64 "$OUR/Contents/MacOS/$B" --enable-logging=stderr
pbcopy <"$OUT"
echo; echo "好了，結果已經複製，直接貼回對話就可以。"
