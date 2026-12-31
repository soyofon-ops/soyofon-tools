# 排軸器

使用者替一個 FF14 職業排技能順序，程式算出時間、冷卻和量譜對不對。每一步都能復原，改了就自動存檔。

## Sub-features

- `rotation-edit` 加入和刪除 GCD，合計的數量和時間跟著變。
- `rotation-undo` 用按鈕或鍵盤復原和重做。
- `rotation-warn` 技能還不能用時說明原因。
- `rotation-plans` 新增一份空白的、改名、在幾份之間切換。
- `rotation-job` 換職業，各職業的軸分開。
- `rotation-own` 刪掉自訂技能後復原，視窗還在，那個技能不會回到軸上。
- `rotation-keep` 重開程式後內容都在。

## How to get to it (user POV)

- 設定視窗「FF14 排軸」的「打開排軸器」。
- 同一頁的「職業與技能」，直接到選職業的頁面。
- 系統匣面板的「開始排軸」和選單（這裡測不到）。

## Driving it with drive.mjs

Preconditions: 開始的狀態。白魔道士有一份 63 個 GCD 的範例「木人兩分半」。

```sh
d click settings button 'FF14 排軸'
d click settings button 打開排軸器
d window rotation shown
d text rotation '63 個 GCD，共 2:30'
d shot rotation sample
# rotation-edit：刪掉第 2 個
d click rotation button '第 2 個 GCD，天輝，0:02.50'
d click rotation button '刪除這個 GCD'
d text rotation '62 個 GCD，共'
# rotation-undo：按鈕復原、鍵盤重做、鍵盤復原
d click rotation button 復原上一步
d text rotation '63 個 GCD，共 2:30'
d press rotation Control+y
d text rotation '62 個 GCD，共'
d press rotation Control+z
d text rotation '63 個 GCD，共 2:30'
# rotation-plans：新增空白、改名、加一個 GCD
d click rotation button 換一份
d click rotation button 新增空白
d text rotation '1 個 GCD，共 0:02'
d fill rotation textbox 這份軸的名稱 檢查用
d click rotation button 天輝，可以用
d text rotation '2 個 GCD，共 0:05'
d see rotation button '第 2 個 GCD，天輝，0:02.50' pressed=true
# rotation-warn：沒有血百合，苦難之心不能用
d see rotation button '苦難之心，還差 3 朵血百合，要先用 安慰之心 或 狂喜之心'
d shot rotation new-plan
d saved rotations | grep '"name": "檢查用"'
# rotation-job：從另一個入口換成騎士，再換回來
d click settings button 職業與技能
d click rotation button 騎士
d see rotation button 騎士 pressed=true
d shot rotation jobs
d click rotation button 開始排軸
d see rotation textbox 這份軸的名稱 value=木人兩分半
d click rotation button 騎士
d click rotation button 白魔道士
d click rotation button 開始排軸
d see rotation textbox 這份軸的名稱 value=檢查用
# rotation-own：加入又拿掉自訂技能，刪除它，再復原到還有它的時候
d click rotation button 白魔道士
d click rotation button 新增技能
d click rotation button 開始排軸
d click rotation button 新技能，可以用
d click rotation button 拿掉新技能
d click rotation button 白魔道士
d click rotation button 刪除新技能
d click rotation button 開始排軸
d click rotation button 復原上一步
d text rotation '2 個 GCD，共 0:05'
d gone rotation button 拿掉新技能
d doctor
# rotation-keep：重開後停在同一個職業、同一份
d restart
d again
d click settings button 'FF14 排軸'
d click settings button 打開排軸器
d see rotation textbox 這份軸的名稱 value=檢查用
d text rotation '2 個 GCD，共 0:05'
```

## Gotchas

- GCD 按鈕的名稱包含編號、技能和時間，前面的一改，後面的名稱全部跟著變。先 `d tree rotation` 再點。
- 技能按鈕的名稱包含能不能用，例如「天輝，可以用」。條件一變名稱就變。
- 連續打字算同一步，按一次復原就全部退回。
- 復原紀錄只在這次執行期間有效，重開後就沒有。
- 技能數值以繁中服官網為準。這裡只檢查操作，數值對不對由 `npm test` 的 `rotation` 測試和官網資料確認。
