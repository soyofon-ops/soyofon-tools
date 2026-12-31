# 提醒

使用者設一次性的提醒，時間到時秘書用氣泡說出來。不需要 Claude Code。

## Sub-features

- `remind-add` 新增提醒，沒填內容或時間已過就不能按。
- `remind-change` 修改還沒到的提醒。
- `remind-off` 取消提醒，留在「最近結束的」。
- `remind-due` 時間到時，秘書顯示中就跳出氣泡，按「知道了」才結束。
- `remind-keep` 重開程式後還在。

## How to get to it (user POV)

- 秘書對話視窗左邊的「提醒」。對話視窗從設定「小秘書」的「說話」打開。
- 滑鼠移到秘書身上出現的「說話」按鈕，再按「提醒」。
- 直接跟秘書說「10 分鐘後提醒我關火」（要有 Claude Code，這裡測不到）。

## Driving it with drive.mjs

Preconditions: 開始的狀態。

```sh
d click settings button 小秘書
d click settings switch 顯示小秘書
d window figure shown
d click settings button 說話
d window chat shown
d click chat button 提醒
d text chat 還沒有提醒
# remind-add：沒填內容不能按，填了才能新增
d click chat button 新增提醒
d see chat button 新增 disabled=true
d fill chat textbox 提醒什麼 倒垃圾
d see chat button 新增 disabled=false
d click chat button 1\ 小時後
d click chat button 新增
d see chat button 取消提醒：倒垃圾
# remind-change
d click chat button 修改提醒：倒垃圾
d fill chat textbox 提醒什麼 倒回收
d click chat button 存好
d see chat button 取消提醒：倒回收
d saved reminders | grep '"what": "倒回收"'
# remind-keep：重開後還在。這次從秘書旁邊的按鈕進去
d restart
d window figure shown
d x mousemove 1400 750
d click figure button 說話
d click chat button '提醒 1 個還沒到'
d see chat button 取消提醒：倒回收
# remind-off
d click chat button 取消提醒：倒回收
d gone chat button 取消提醒：倒回收
d text chat 最近結束的
d text chat 已取消
# remind-due：設在下一分鐘，等它響
d click chat button 新增提醒
d fill chat textbox 提醒什麼 關火
due=$(( (($(date +%s) + 8) / 60 + 1) * 60 ))
d fill chat textbox 幾點 "$(TZ=${TZ:-Asia/Taipei} date -d @$due +%H:%M)"
d click chat button 新增
d see chat button 取消提醒：關火
sleep $(( due - $(date +%s) ))
d see chat button 知道了
d window bubble shown
d text bubble 關火
d shot desktop due
d shot bubble due-bubble
d click chat button 知道了
d gone chat button 知道了
d text chat 提醒過了
d saved reminders | grep '"state": "told"'
```

## Gotchas

- 秘書隱藏時，時間到改用系統通知，提醒直接變成「提醒過了」，沒有「知道了」可按。要測氣泡就先顯示秘書。虛擬螢幕看不到系統通知。
- 時間只能填到分鐘，`remind-due` 最多要等一分鐘多。
- 程式的時區是 `TZ`，沒設定時用 `Asia/Taipei`，和容器的 `date` 不同。
- 午夜前一分鐘設的提醒會跑到隔天的時間，但日期還是今天，不能新增。
- 秘書旁邊的按鈕，真的滑鼠移到她身上才會出現，要先 `d x mousemove 1400 750`。設定視窗開著時會擋住，所以先 `d restart`。
- 有還沒到的提醒時，「提醒」按鈕的名稱會帶數量，例如「提醒 1 個還沒到」。
- 沒有匯入模型時，秘書的位置顯示「還沒有 Live2D 模型。」，按鈕照常可用。
