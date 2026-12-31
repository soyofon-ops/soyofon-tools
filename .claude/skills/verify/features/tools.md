# 選用的小工具

使用者勾選要用哪些小工具。沒勾的不開視窗、不佔快捷鍵，也不出現在設定左邊，但設定和資料都留著。

## Sub-features

- `tools-off` 取消勾選後，它的視窗和左邊的項目一起消失。
- `tools-on` 再勾選就回來，原本的設定還在。
- `tools-none` 全部關掉後，再點一次程式就能打開設定。
- `tools-keep` 重開程式後維持一樣。

## How to get to it (user POV)

- 設定視窗左邊的「小工具」。
- 全部關掉時，系統匣面板的「選要用的小工具」（這裡測不到）。
- 設定視窗關著時，再點一次程式。

## Driving it with drive.mjs

Preconditions: 開始的狀態。

```sh
# 先改一個時鐘設定，等一下確認它還在
d click settings button 晶劍
d see settings button 晶劍 pressed=true
# tools-off：關掉時鐘
d click settings button 小工具
d text settings '開啟 3 個'
d click settings checkbox 時鐘
d text settings '開啟 2 個'
d window clock closed
d gone settings button 時鐘
# tools-on：打開後馬上顯示，主題還是晶劍
d click settings checkbox 時鐘
d window clock shown
d click settings button 時鐘
d see settings button 晶劍 pressed=true
# tools-none：排軸器開著時關掉 FF14，視窗跟著關
d click settings button 'FF14 排軸'
d click settings button 打開排軸器
d window rotation shown
d click settings button 小工具
d click settings checkbox 'FF14 排軸'
d window rotation closed
d click settings checkbox 小秘書
d click settings checkbox 時鐘
d text settings 全部關閉
d shot settings all-off
# tools-keep：重開後什麼視窗都沒有，再點一次程式才出現設定
d restart
d window clock closed
d window settings closed
d again
d window settings shown
d click settings button 小工具
d see settings checkbox 時鐘 checked=false
d see settings checkbox 小秘書 checked=false
d see settings checkbox 'FF14 排軸' checked=false
```

## Gotchas

- 秘書正在做事時，取消勾選會先問要不要停下來。這裡沒有 Claude Code，做不出那個狀態。
- 秘書的名稱可以改，勾選框和左邊的項目會跟著變。開始時叫「小秘書」。
