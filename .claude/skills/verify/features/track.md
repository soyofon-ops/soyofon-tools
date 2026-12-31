# 浮動軸

把排好的軸浮在遊戲畫面上，照時間往前捲。使用者用快捷鍵操作，不用離開遊戲。每次啟動程式都是關的，要自己打開。

## Sub-features

- `track-show` 打開和收起，兩個入口的狀態一致。
- `track-play` 用快捷鍵開始、暫停、從頭開始。
- `track-keys` 收起後快捷鍵就不再作用。
- `track-quiet` 重開程式後是關的。

## How to get to it (user POV)

- 排軸器右上角的「浮到遊戲上」，打開後變成「收起浮動軸」。
- 設定「FF14」右上角的「顯示浮動軸」。
- 打開後的快捷鍵：Ctrl+Alt+S 開始或暫停，Ctrl+Alt+F 從頭開始，Ctrl+Alt+A 對齊，Ctrl+Alt+D 退一個 GCD。
- 系統匣面板和選單（這裡測不到）。

## Driving it with drive.mjs

Preconditions: 開始的狀態。

```sh
# track-show：從設定打開，停在倒數 5 秒
d click settings button FF14
d click settings switch 顯示浮動軸
d window track shown
d see track img 浮動軸，-5
d text track 準備好了
d shot track waiting
# track-play：開始後過了倒數，暫停後停住，再從頭開始
d x key ctrl+alt+s
d gone track img 浮動軸，-5
d see track img 浮動軸，0:01
d x key ctrl+alt+s
d text track 暫停中
d shot track paused
d x key ctrl+alt+f
d notext track 暫停中
d see track img 浮動軸，-3
# 從排軸器收起，設定裡的開關跟著變
d click settings tab 總覽
d click settings button 打開排軸器
d click rotation button 收起浮動軸
d window track closed
d see settings switch 顯示浮動軸 checked=false
# track-keys：收起後按快捷鍵，再打開時仍停在倒數
d x key ctrl+alt+s
d click rotation button 浮到遊戲上
d window track shown
d see track img 浮動軸，-5
d text track 準備好了
# track-quiet：開著的時候結束程式，下次啟動是關的
d restart
d window track closed
```

## Gotchas

- Linux 也能打開浮動軸，但使用者只在 Windows 上用。Mac 版沒有這個功能，會顯示「浮動軸和 GCD 監控目前只有 Windows 版。」，這裡看不到那個畫面。
- 播放中的名稱每秒都變，只等一個還沒到的時間。`see` 最多等 5 秒，倒數預設就是 5 秒，所以先等 `-5` 消失，再等 `0:01`。
- 真的遊戲蓋住時有沒有浮在上面，只能在 Windows 上確認。
