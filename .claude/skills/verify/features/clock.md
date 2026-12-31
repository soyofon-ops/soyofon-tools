# 桌面時鐘

浮在桌面上的時鐘。使用者可以換主題、選擇顯示什麼、拖到別的位置、鎖定後讓滑鼠穿透，或暫時隱藏。

## Sub-features

- `clock-theme` 換主題，時鐘和設定裡的預覽一起變。
- `clock-content` 開關秒數、日期和遊戲時間。
- `clock-lock` 鎖定後滑鼠穿透，可以再解鎖。
- `clock-move` 用滑鼠拖到別的位置。
- `clock-hide` 隱藏和再顯示。
- `clock-keep` 關掉程式再打開，設定和位置都在。

## How to get to it (user POV)

- 設定視窗左邊的「時鐘」，裡面有「外觀」、「遊戲時間」、「視窗」。
- 滑鼠移到時鐘上，上方出現置頂、鎖定、設定、隱藏四個按鈕。
- 快捷鍵 Ctrl+Alt+L，一次鎖定或解鎖所有浮動視窗。
- 系統匣面板和選單（這裡測不到）。

## Driving it with drive.mjs

Preconditions: 開始的狀態。

```sh
# clock-theme：換成翅脈
d click settings button 翅脈
d see settings button 翅脈 pressed=true
d see settings button 光帶 pressed=false
d shot clock theme-wing
# clock-content：關掉秒數，打開遊戲時間
d see settings switch 秒數 checked=true
d click settings switch 秒數
d see settings switch 秒數 checked=false
d click settings tab 遊戲時間
d click settings switch 在時鐘上顯示遊戲時間
d see settings switch 在時鐘上顯示遊戲時間 checked=false
d shot clock content-less
# clock-lock：從設定鎖，用快捷鍵解，再用快捷鍵鎖和解
d click settings tab 視窗
d click settings switch 鎖定
d see settings switch 鎖定 checked=true
d x key ctrl+alt+l
d see settings switch 鎖定 checked=false
d x key ctrl+alt+l
d see settings switch 鎖定 checked=true
d x key ctrl+alt+l
d see settings switch 鎖定 checked=false
# clock-hide：從設定隱藏再顯示
d click settings switch 顯示時鐘
d window clock hidden
d click settings switch 顯示時鐘
d window clock shown
# clock-keep：重開後只有時鐘，沒有設定視窗擋在上面
d restart
d window clock shown
d window settings closed
# clock-move：滑鼠移上去，按鈕出現，再拖 100, 70
d windows
d x mousemove 700 480
d see clock button 鎖定位置
d x mousedown 1
d x mousemove 760 520 sleep 0.2 mousemove 800 550 sleep 0.2 mouseup 1
d saved settings | grep -A1 '"x": 609' | grep '"y": 414'
d shot desktop moved
# 從時鐘上的按鈕打開設定，剛才改的都還在
d click clock button 時鐘設定
d window settings shown
d see settings button 翅脈 pressed=true
d see settings switch 秒數 checked=false
# 從時鐘上的按鈕隱藏
d click clock button 隱藏時鐘
d window clock hidden
```

## Gotchas

- 設定視窗會蓋住時鐘，真的滑鼠會點到設定視窗。要用滑鼠操作時鐘，先 `d restart`，設定視窗就不會打開。
- 時鐘上的按鈕只有真的滑鼠移上去才會出現。`d click` 不會移動真的滑鼠，要先 `d x mousemove`。
- 開始位置在螢幕中央，翅脈主題是 x 509、y 344。改了時鐘尺寸或虛擬螢幕大小時，拖曳後的 609、414 也要跟著改。
- 預覽裡的時間會走，不要比對整段文字。
