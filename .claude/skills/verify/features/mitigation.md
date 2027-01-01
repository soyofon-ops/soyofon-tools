# 減傷軸

使用者替一個關卡排全隊的減傷，看每一招有哪些減傷、打完剩多少血。可以從空白開始排，也可以貼 FFLogs 網址匯入一場。每個關卡能存很多份，改了就自動存檔。

## Sub-features

- `mitigation-connect` 第一次匯入前填金鑰，填錯會說明。
- `mitigation-import` 讀報告、選一場、選人、改滿血量，存成新的一份。
- `mitigation-board` 點招式和職業，血量和下方的減傷跟著變；低於四成變黃色。英文招式名稱換成繁中服的，查不到的保留原文。
- `mitigation-crowded` 招式超過 3 行時有自己的捲軸，下面每個人都看得到。
- `mitigation-given` 單體減傷寫著給誰，點技能可以改，打坦克的招式只算給到那位坦克的。
- `mitigation-place` 點技能或拖曳來放，冷卻還沒好會擋下來；拿掉、復原。
- `mitigation-play` 播放、暫停、倍速、從頭開始，點或拖時間來選一刻，看那時開著的減傷，技能放到那個時間。
- `mitigation-edit` 改職業、滿血量、王的招式。
- `mitigation-records` 新增空白、複製、改名、刪除，關卡分開放。
- `mitigation-keep` 重開程式後內容都在，沒有玩家名字。

## How to get to it (user POV)

- 設定「FF14」的「總覽」：「打開減傷軸」，還有 FFLogs 的「連接」和「換一組」。
- 系統匣面板的「減傷軸」和選單（這裡測不到）。

## Driving it with drive.mjs

Preconditions: 開始的狀態。五個關卡，都是 0 份。

```sh
d click settings button FF14
d text settings 未連接
d click settings button 打開減傷軸
d window mitigation shown
d text mitigation '要看哪個關卡？'
# mitigation-connect：先填錯，再填對
d click mitigation button '匯入 FFLogs 網址'
d shot mitigation connect
d fill mitigation textbox 'Client ID' some-id
d fill mitigation textbox 'Client Secret' wrong
d click mitigation button 連接
d text mitigation 'FFLogs 不收這組金鑰'
d fill mitigation textbox 'Client Secret' right-secret
d click mitigation button 連接
d click mitigation button 繼續
d text settings 已連接
# mitigation-crowded：每秒都有招式的一場，最後一個人也點得到；查不到的名稱保留原文
d fill mitigation textbox 報告網址 'https://www.fflogs.com/reports/aBcD1234eFgH5678#fight=8'
d click mitigation button 讀取
d click mitigation button 匯入並打開
d see mitigation button '0:03，風之魔技，9.0 萬' pressed=true
d see mitigation button '0:08，Made Up Attack，9.3 萬'
d click mitigation button '繪靈法師，剩 12.0 萬'
d shot mitigation crowded
d x mousemove 700 220
d x click 5
d shot mitigation crowded-scrolled
d click mitigation button 'M8S 的紀錄'
d click mitigation button "刪除：$(TZ=${TZ:-Asia/Taipei} date +%-m/%-d) 匯入"
d click mitigation button 刪除
d click mitigation button '匯入 FFLogs 網址'
# mitigation-import：看不到的報告、對的報告、少選一個人
d fill mitigation textbox 報告網址 'https://www.fflogs.com/reports/zzzzzzzzzzzzzzzz'
d click mitigation button 讀取
d text mitigation '找不到這份報告，或它是私人的'
d fill mitigation textbox 報告網址 'https://www.fflogs.com/reports/aBcD1234eFgH5678#fight=7'
d click mitigation button 讀取
d see mitigation radio '7:02 M8S 通關 21:01' checked=true
d text mitigation '匯入 8 人的減傷，共 71 次。'
d click mitigation checkbox '舞者 PlayerG'
d text mitigation '匯入 7 人的減傷，共 67 次。其他人先空著'
d fill mitigation textbox 戰士的滿血量 200000
d shot mitigation import
d click mitigation button 匯入並打開
# mitigation-board：打坦克的那一招只扣被打的人，剩不到四成
d see mitigation button 空著
d click mitigation button '0:27，一刀兩斷，19.7 萬'
d see mitigation button '戰士，剩 0.3 萬，血很低'
d see mitigation button '騎士，剩 30.6 萬'
d click mitigation button '戰士，剩 0.3 萬，血很低'
d shot mitigation board
# mitigation-given：匯入時帶入對象、改成別人、重開後還在
d click mitigation button '白魔道士，剩 20.4 萬'
d click mitigation button '神祝禱，白魔道士給戰士，0:13'
d see mitigation button 戰士 pressed=true
d shot mitigation given
d click mitigation button '0:27，一刀兩斷，19.7 萬'
d text mitigation '白魔道士 → 戰士'
d click mitigation button '神祝禱，白魔道士給戰士，0:13'
d click mitigation button 騎士
d see mitigation button '神祝禱，白魔道士給騎士，0:13' pressed=true
d click mitigation button '0:27，一刀兩斷，19.7 萬'
d notext mitigation '白魔道士 → '
d click mitigation button '戰士，剩 0.3 萬，血很低'
# mitigation-place：點、擋下來、復原；拖過去、拿掉
d click mitigation button 放上鐵壁
d see mitigation button '鐵壁，戰士，0:25' pressed=true
d click mitigation button 放上鐵壁
d text mitigation '鐵壁在 1:56 才冷卻好。'
d click mitigation button 復原上一步
d gone mitigation button '鐵壁，戰士，0:25'
drag() { d x mousemove $((160 + $1)) $((54 + $2)); d x mousedown 1; d x mousemove $((160 + $3 - 9)) $((54 + $4)); d x mousemove $((160 + $3)) $((54 + $4)); d x mouseup 1; }
drag 303 832 651 350
d see mitigation button '鐵壁，戰士，1:00' pressed=true
d press mitigation ArrowRight
d press mitigation ArrowRight
d see mitigation button '鐵壁，戰士，1:01' pressed=true
d press mitigation Delete
d gone mitigation button '鐵壁，戰士，1:01'
# mitigation-play：拖到 0:30、放技能；播放會走，空白鍵暫停，點招式回到招式的畫面
d x mousemove $((160 + 200 + 400)) $((54 + 131)); d x mousedown 1; d x mousemove $((160 + 200 + 300)) $((54 + 131)); d x mousemove $((160 + 200 + 225)) $((54 + 131)); d x mouseup 1
d see mitigation slider 時間
d text mitigation 這時開著的減傷
d text mitigation '點技能放到 0:30'
d shot mitigation moment
d click mitigation button 放上鐵壁
d see mitigation button '鐵壁，戰士，0:30' pressed=true
d click mitigation button 復原上一步
d click mitigation button 從頭開始
d text mitigation '點技能放到 0:00'
d click mitigation button '4 倍'
d press mitigation ' '
d see mitigation button 暫停
d notext mitigation '點技能放到 0:00'
d press mitigation ' '
d see mitigation button 播放
d shot mitigation played
d click mitigation button '0:27，一刀兩斷，19.7 萬'
d notext mitigation 這時開著的減傷
# mitigation-edit：改招式、換職業
d click mitigation button 編輯這一招
d fill mitigation textbox 名稱 死刑
d fill mitigation textbox 傷害 100000
d shot mitigation hit
d click mitigation button 儲存
d see mitigation button '0:27，死刑，10.0 萬'
d see mitigation button '戰士，剩 10.0 萬' pressed=true
d click mitigation button 編輯職業和資訊
d choose mitigation '坦克 2的職業' 暗黑騎士
d text mitigation '戰士換成暗黑騎士：雪仇會留在原本的時間，戰士的其他減傷會拿掉。'
d shot mitigation edit
d click mitigation button 套用
d see mitigation button '雪仇，暗黑騎士，0:09'
d gone mitigation button '擺脫，暗黑騎士，0:10'
d fill mitigation textbox 這份減傷軸的名稱 固定隊
# mitigation-records：複製、改名、刪除、新增空白
d click mitigation button 複製一份
d see mitigation textbox 這份減傷軸的名稱 value='固定隊 2'
d click mitigation button 'M8S 的紀錄'
d text mitigation 從固定隊複製
d click mitigation button '改名：固定隊 2'
d fill mitigation textbox 新的名稱 野隊
d press mitigation Enter
d shot mitigation records
d click mitigation button '刪除：野隊'
d click mitigation button 刪除
d notext mitigation 野隊
d click mitigation button 關卡
d click mitigation button 新增關卡
d fill mitigation textbox 關卡名稱 極佐拉加
d see mitigation button 極 pressed=true
d click mitigation button 新增
d text mitigation 這個關卡還沒有減傷軸
d click mitigation button 新增空白減傷軸
d choose mitigation '坦克 1的職業' 絕槍戰士
d click mitigation button 開始排
d text mitigation 還沒有王的招式
d shot mitigation blank
d click mitigation button 新增王的招式
d fill mitigation textbox 時間（分:秒） 0:20
d fill mitigation textbox 傷害 90000
d click mitigation button 新增
d click mitigation button 放上光之心
d see mitigation button '0:20，全體攻擊，9.0 萬' pressed=true
d text settings '上次看 極佐拉加，新的減傷軸'
# mitigation-keep：重開後還在，檔案裡沒有名字
d saved mitigations | grep '"name": "固定隊"'
! d saved mitigations | grep Player
d doctor
d restart
d again
d click settings button FF14
d text settings '上次看 極佐拉加，新的減傷軸'
d click settings button 打開減傷軸
d click mitigation button '極佐拉加 1 份'
d shot mitigation kept
```

## Gotchas

- 這份假報告是編的，招式名稱、傷害和真的 M8S 無關。真的紀錄長什麼樣子這裡測不到。
- 招式按鈕的名稱包含時間、繁中招式名稱和傷害，職業按鈕包含選中那一招打完剩的血，前面一改就跟著變。
- 時間顯示到秒，實際存到 0.1 秒。
- 拖曳用真的滑鼠座標，視窗要在一開始的位置和大小。
- 這裡沒有系統的加密功能，所以連接後會多一頁說明，重開後要再填一次金鑰。Windows 和 Mac 不會這樣。
