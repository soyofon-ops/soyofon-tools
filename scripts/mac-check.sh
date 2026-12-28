#!/bin/bash
# Installs the finished program the way a person would, opens it and keeps pictures of it in seen/.
set -eo pipefail
mkdir -p seen
hdiutil attach -nobrowse -mountpoint /tmp/dmg dist/DesktopTools-*-mac.dmg >/dev/null
ls -la /tmp/dmg
rm -rf "/Applications/DesktopTools.app"
cp -R "/tmp/dmg/DesktopTools.app" /Applications/
hdiutil detach /tmp/dmg >/dev/null
app="/Applications/DesktopTools.app"
find "$app" | LC_ALL=C grep "[^ -~]" && { echo "a name that is not plain letters: no WebGL on some Macs"; exit 1; }
codesign --verify --deep --strict --verbose=1 "$app"
codesign -dv "$app" 2>&1 | grep -E "Identifier|Signature|flags"
lipo -archs "$app/Contents/MacOS/DesktopTools"
/usr/libexec/PlistBuddy -c 'Print :LSUIElement' -c 'Print :CFBundleShortVersionString' -c 'Print :LSMinimumSystemVersion' "$app/Contents/Info.plist"
spctl -a -vv "$app" 2>&1 || true
node scripts/mac-check.mjs
# the way it really starts
open -a "$app"; sleep 8
pgrep -fl "Contents/MacOS/DesktopTools" | head -3
screencapture -x seen/opened.png || true
osascript -e 'tell application "System Events" to get name of every process whose background only is false' || true
osascript -e 'tell application "System Events" to tell process "DesktopTools" to click menu bar item 1 of menu bar 2' && sleep 2 && screencapture -x seen/menubar.png || echo "menu bar could not be clicked"
pkill -f "Contents/MacOS/DesktopTools" || true
sleep 2
# and as an Intel program
if arch -x86_64 /usr/bin/true 2>/dev/null; then
  arch -x86_64 "$app/Contents/MacOS/DesktopTools" & sleep 15; pgrep -f "Contents/MacOS/DesktopTools" >/dev/null && echo "intel part runs"; pkill -f "Contents/MacOS/DesktopTools" || true
else echo "no Rosetta here"; fi
