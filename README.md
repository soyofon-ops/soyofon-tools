# 桌面小工具

目前有：桌面時鐘（光帶、翅脈、晶劍）、FF14 排軸器（青魔道士以外的 21 個戰鬥職業）、FF14 減傷軸（可以從 FFLogs 匯入）、浮在遊戲上的滾動軸（Windows）、GCD 監控（Windows）、Claude 秘書（Live2D 角色、子機器人分工與排程）、系統匣面板與設定。

- `npm install`，再 `npm run dev`：開發時執行
- `npm test`、`npm run check`：測試與型別檢查
- `.claude/skills/verify`：給 Claude 用的實機檢查，在 Linux 的虛擬螢幕裡打開真的程式操作和截圖，設定和使用者的分開。`scripts/recipes.sh` 一次跑完主要功能
- 發新版：改 `package.json` 的版本，把 `src/shared/notes.ts` 的 `NOTES_OF` 改成同一版、整份清單換成這次的項目（不要接在舊的後面），推到 `main`。GitHub Actions（`.github/workflows/update.yml`）會測試、做更新檔、放到 `updates` 分支，程式一小時內會自己下載好
- `npm run dist:update -- <私鑰>`：手動做更新檔 `dist/DesktopTools-update.zip`。沒有私鑰也能做；從「下載」資料夾自動找到的檔案要有簽章，從這個 repo 拿的不用
- `npm run dist:win`：打包 Windows 版到 `dist/`。在 Linux 或 macOS 上打包前，先執行 `npm i --no-save --force @koromix/koffi-win32-x64@3.5.1`
- Mac 版：把 `main` 推到 `mac` 分支。`.github/workflows/mac.yml` 會打包 `.dmg`、在 Intel 和 Apple 晶片的 Mac 上實際打開檢查（`scripts/mac-check.*`），都沒問題才放到 Releases，截圖在 `mac-check-*` 分支。只有要給完整程式時才需要；平常的更新檔兩邊通用。沒有 Apple 開發者帳號，所以第一次打開要手動允許
- Mac 版的程式名稱和路徑只能用英文（`DesktopTools`，連裡面的 Helper 也是）。放在中文路徑時 macOS 15.0.1 不給 WebGL，Live2D 會畫不出來，`scripts/mac-check.sh` 會擋下來
- `mac-kit/make.sh`：在使用者的 Mac 上現場組出程式（原版 Electron 當外殼、放進同資料夾的 `app.asar` 和 `icon.icns`、當場簽章），確認繪圖加速有起來才安裝，45 不行就用 44。更新檔在 Electron 44 和 45 上通用（`src/shared/update.ts` 的 `runsOn`），所以不要用只有 45 才有的功能
- `node --experimental-strip-types scripts/replay.ts <錄製資料夾>`：把錄下來的圖示重新判斷一次

- `src/shared`：不碰畫面的計算（時鐘尺寸、遊戲時間、設定檔、看轉圈）
- `src/shared/rotation`：排軸計算；技能資料在 `jobs/`，遊戲改版只要改這裡
- `src/shared/mitigation`：減傷軸。`skills.ts` 列出哪些技能算減傷、保護誰，時間和冷卻直接用排軸器的技能資料；`calc.ts` 算冷卻、哪些減傷蓋到、剩多少血；`file.ts` 整理存檔；`fflogs.ts` 讀懂網址和 FFLogs 的回答；`attack-names.json` 是王的招式的繁中服名稱，繁中服改版後執行 `python3 scripts/attack-names.py` 重新產生
- `src/main/fflogs.ts`：向 FFLogs 拿公開紀錄。使用者自己申請的金鑰用系統的加密存在 `fflogs.json`，只送給 `www.fflogs.com`；不能加密時只留到程式關閉。玩家名字只在匯入時顯示，不存
- `src/main/mitigations.ts`：減傷軸的存檔 `mitigations.json`，和排軸、設定分開
- `src/shared/gcd.ts`、`watcher.ts`：從畫面看出 GCD 轉圈、能不能按、圖示在不在
- `src/shared/monitor.ts`：決定什麼時候算慢
- `src/shared/track.ts`：浮動軸的計時與版面
- `src/main/floating.ts`：時鐘和浮動軸共用的透明視窗
- `src/shared/secretary.ts`：秘書與子機器人的設定、給 Claude 的說明、錯誤的說法
- `src/shared/greet.ts`：點秘書時說的話。語氣範本的台詞寫在這裡；自己寫的個性由 `desk.ts` 的 `writeGreets` 請 Claude 想一次，存在設定的 `greets`，還沒有時用一般的
- `src/shared/usage.ts`、`src/renderer/settings/Usage.tsx`：連線頁籤的 Claude 用量。`claude.ts` 的 `askUsage` 問 Claude Code，不送訊息。SDK 把這個功能標為實驗中，拿不到時只有這一區會說明
- `src/shared/mention.ts`、`src/renderer/ui/Mention.tsx`：輸入 @ 選子機器人。選了之後，`desk.ts` 只讓秘書交給選到的
- `src/shared/pictures.ts`、`src/renderer/ui/usePictures.ts`、`Pictures.tsx`：對話附圖。視窗先把圖重畫、縮小（順便去掉拍攝地點等資料），`desk.ts` 存在使用者資料夾的 `secretary/pictures/`，連同訊息交給秘書和分到工作的子機器人；按「新對話」時刪掉，Claude Code 那邊有圖的對話紀錄也一起刪
- `src/main/secretary/show.ts`：秘書和子機器人貼圖給使用者的 `show_picture` 工具。能上網的從網路拿（只收 https，不連本機和家用網路，每次轉址都再檢查）；有工作目錄的只能拿目錄裡的檔案，不能連網。原檔存在 `secretary/pictures/`，按「新對話」時刪掉。排程執行時沒有這個工具
- `src/shared/talks.ts`、`src/main/secretary/talks.ts`、`src/renderer/chat/Talks.tsx`：對話視窗的「最近項目」，用 SDK 的 `listSessions` 和 `getSessionMessages` 讀這台電腦上的 Claude Code 對話，只讀不改。「拿去問秘書」把那段對話的後面部分附在訊息裡；「在終端機繼續」開 `claude --resume`
- 秘書新增和修改子機器人：`claude.ts` 的 add_bot、change_bot 工具，`desk.ts` 的 `proposeBot`、`proposeChange` 先把 `BotCard` 拿給使用者看，同意才存。只能改名稱、專長、做事方式、能做什麼；工作目錄由使用者在系統的視窗選，權限模式、模型、開關和刪除只能在設定裡改
- `src/shared/schedule.ts`、`src/main/secretary/agenda.ts`、`crew.ts`：排程的時間計算、到點執行與紀錄、同時做幾個和同一目錄不同時改
- `src/shared/remind.ts`、`src/renderer/chat/Reminders.tsx`：只提醒一次的提醒，和對話視窗裡集中管理的頁面。秘書用 remind 工具設，存在 `secretary/reminders.json`，時間到不用問 Claude；`index.ts` 的 `tellDue` 決定用氣泡或系統通知，並響一聲
- `src/shared/speaker.ts`、`bubble-layout.ts`、`src/main/secretary/bubble.ts`：氣泡的節奏、樣子與擺放；秘書用 AskUserQuestion 發問時，選項在 `src/renderer/bubble` 和 `chat` 都能點
- `src/shared/fleet.ts`、`src/main/secretary/fleet.ts`、`src/renderer/fleet`：子機器人做事時在角色上方飛的飛碟，滑鼠一律穿透。`desk.ts` 的 `launch` 決定誰在飛，沒人做事時沒有這個視窗
- 設定的「小工具」頁籤（`src/renderer/settings/ToolsPage.tsx`）決定用哪些小工具，存在設定檔的 `tools`。沒勾的不開視窗、不佔快捷鍵、不出現在選單，秘書的排程也不跑（`src/main/index.ts` 的 `setTool`）；各自的「顯示」開關只是暫時收起來
- `src/shared/figure.ts`、`src/renderer/figure/stage.ts`：讀懂各種 model3.json；表情、動作、眨眼、視線、嘴型
- `src/main/secretary`：`desk.ts` 對話與分工、`claude.ts` 透過 Claude Agent SDK 使用這台電腦上的 Claude Code、`cli.ts` 找執行檔與確認登入、`figures.ts` 匯入模型
- `src/main/boot.ts`、`update.ts`、`src/shared/update.ts`：啟動時挑最新的版本；更新放在使用者資料夾的 `versions/`，開不起來會退回。`src/main/github.ts` 用電腦上的 Git 和它記住的登入去拿更新，程式不碰密碼或權杖。換 Electron 大版本、改 `boot.ts` 或加有編譯部分的套件時，把 `SHELL` 加一，並給完整的程式
- `src/main`：視窗、系統匣、存檔
- `src/renderer`：`clock` 時鐘、`panel` 系統匣面板、`settings` 設定、`rotation` 排軸器、`mitigation` 減傷軸、`track` 浮動軸、`figure` 秘書角色、`bubble` 角色旁邊的氣泡、`fleet` 角色上方的飛碟、`chat` 對話視窗、`select` 框選、`watch` 看轉圈

只看螢幕畫面。不讀遊戲記憶體、不攔封包、不改遊戲檔、不送按鍵。


## 秘書

- 用使用者自己安裝並登入的 Claude Code 說話，程式不附帶它，也不讀登入檔。這種登入方式只適合自己用；要給別人用時，請改成 API 金鑰。
- 排程只在程式執行時才會做。秘書用 schedule 工具排的，一定先拿給使用者看，同意才算數。每次執行會附上同一排程上次的報告。
- 不載入使用者 Claude Code 的設定、外掛和連接器。子機器人只靠想，或能上網查。設定工作目錄後，它只做那些目錄裡的工作，不能用上網的工具。最多 5 個：主要的存在 `Bot.folder`（指令從那裡開始，舊版也讀得懂），其他的在 `Bot.more`；加目錄時權限回到只做計畫。
- 權限模式（`Bot.mode`）：每次先問 `manual`、直接改檔 `edits`、只做計畫 `plan`（預設）、自動判斷 `auto`。`claude.ts` 的 `gate` 在每次使用工具前決定放行、問使用者、交給 Claude Code 的安全檢查，或拒絕；讀檔和改檔的範圍由 `fence` 檢查，但指令一旦執行就限制不了範圍。只有 `auto` 用 Claude Code 自己的模式，用不了時直接停下來說明，不會換成別種。要問的動作由 `desk.ts` 的 `permit` 一個一個問；排程時沒有人能回答，就不做。
- `src/main/secretary/git.ts`：每種模式都有的唯讀 Git 工具，指令由程式自己組，不能改東西。
- Live2D 模型和 Cubism Core 都不附在程式裡，由使用者匯入和下載，存在使用者資料夾的 `secretary/`。
