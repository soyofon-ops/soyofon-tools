---
name: verify
description: 實際操作桌面小工具（Electron）並留下證據：時鐘、設定、排軸器、浮動軸、提醒和秘書視窗。改了 src 之後要確認畫面或行為、重現問題，或 playbook 要求「實機操作」時使用。只能在 Linux（雲端容器）執行。
---

# 實際操作桌面小工具

`scripts/drive.mjs` 會打包目前的程式碼，在自己的虛擬螢幕和全新的設定資料夾裡打開真的程式，再照指令點選、打字、截圖。要測的功能和現成步驟在 [`features/`](features/README.md)，先看索引。

以下指令都在專案根目錄執行，`d` 是這個簡寫：

```sh
d() { .claude/skills/verify/scripts/drive.mjs "$@"; }
```

## Launch

第一次使用要先準備：

```sh
npm ci --legacy-peer-deps
which Xvfb xdotool import || { apt-get update; apt-get install -y xvfb xdotool imagemagick; }
```

啟動：

```sh
d launch
```

印出 `ready: run <id>` 和證據資料夾才算可以操作，大約 3 秒。這時設定視窗和時鐘都已打開，沒有任何存檔。啟動失敗會印出原因，並自己收乾淨。

- 改了 `src` 之後要 `d stop` 再 `d launch`。執行中的是啟動當時的副本。
- 可以同時開好幾份，各有自己的螢幕和設定。這時每個指令都要加 `--run <id>`，例如 `d --run Tbh7No doctor`。
- 不要在使用者的 Windows 或 Mac 上找替代做法。程式在那裡一定會用使用者真正的設定，`launch` 會直接拒絕。

## Doctor

```sh
d doctor
```

只看不改。確認程式還在、設定是隔離的、版本和 `package.json` 相同、`src` 在打包後沒有改過、沒有頁面出錯。有 `BAD` 時結束代碼是 1，就 `d stop` 再重開。操作失敗時，先跑這個再繼續。

## Drive

`d` 不加參數會列出全部指令。每個指令失敗時結束代碼是 1，等待類的最多等 5 秒，不用自己加 `sleep`。

| 要做的事 | 指令 |
|---|---|
| 看有哪些視窗 | `d windows`、`d window rotation shown` |
| 看畫面上有什麼 | `d tree settings` |
| 操作 | `d click settings button 時鐘`、`d fill chat textbox 提醒什麼 關火`、`d press rotation Control+z` |
| 確認結果 | `d see settings switch 鎖定 checked=true`、`d gone …`、`d text …`、`d notext …` |
| 真的滑鼠和全域快捷鍵 | `d x mousemove 700 480`、`d x key ctrl+alt+l` |
| 看寫進檔案的內容 | `d saved settings`、`d saved rotations`、`d saved mitigations`、`d saved reminders` |
| 關掉再打開、再點一次程式 | `d restart`、`d again` |

- 視窗名稱是 `src/renderer` 底下的資料夾名稱：`settings`、`clock`、`rotation`、`track`、`chat`、`figure`、`bubble`、`mitigation`。
- 角色和名稱用 `d tree` 印出來的，名稱要完全相同。`text` 只要包含就算符合，所以要寫長一點：`1 個 GCD` 也會對到 `61 個 GCD`。
- 設定視窗關著時，用 `d again` 打開。使用者再點一次程式也是這樣。

## Evidence

放在 `artifacts/verify/<id>/`（不進 git）。`steps.log` 自動記下每個指令和結果，`program.log` 是程式印出的內容。圖片用 `d shot <視窗|desktop> <名稱>` 存。

- 走使用者的路：點按鈕、按快捷鍵。不要呼叫 `window.api`，也不要直接改存檔。
- 動作和動作後的結果都要留，不只最後一張圖。截圖要自己打開看過，版面和美感用看的才知道。
- 會存檔的功能，除了畫面還要看 `d saved …`，並在 `d restart` 之後確認還在。
- 結論要寫明是在 Linux 測的。Windows 和 Mac 的行為沒有測到。

這裡測不到的：

| 項目 | 原因 |
|---|---|
| 系統匣圖示和面板（`panel`） | 虛擬螢幕沒有系統匣。面板只能從那裡打開 |
| 秘書的回答、子機器人、排程執行、Claude 用量 | 刻意不給它 Claude Code，避免送出訊息、用掉額度。畫面固定是「還沒裝 Claude Code」 |
| Live2D 角色的樣子和動作 | 模型和 Cubism Core 由使用者匯入，不在專案裡 |
| 程式內更新、開機啟動 | 只有打包好的程式才有 |
| 真的 FFLogs 紀錄、金鑰加密保存 | 沒有使用者的金鑰。這裡沒有系統的加密功能，金鑰只留到程式關閉 |
| GCD 監控對遊戲畫面的判斷 | 沒有遊戲畫面。判斷的部分由 `npm test` 的 `gcd`、`watcher`、`monitor` 測試負責 |
| 透明視窗疊在別的視窗上、永遠置頂 | 虛擬螢幕沒有視窗管理員，透明處是黑的，後開的視窗會蓋住時鐘。單看一個視窗用 `d shot clock <名稱>` |

## Cleanup

```sh
d stop
```

只結束這次啟動的程式和螢幕，並刪掉它的暫存設定。證據會留著。失敗的測試也要執行。程式當掉時 `stop` 會回報沒有回應，但一樣會收乾淨。

## Helpers

- `scripts/drive.mjs`：上面所有指令。
- `scripts/fake-fflogs.mjs`：假的 www.fflogs.com，每次啟動都會用它，不需要金鑰，也不會連到外面。報告代碼是 `aBcD1234eFgH5678`，Client Secret 是 `right-secret`，其他的都會被拒絕。
- `scripts/recipes.sh [功能…]`：把 `features/` 裡的步驟照順序各跑一次，每個功能用自己的一份程式，同時進行。例如 `.claude/skills/verify/scripts/recipes.sh clock track`；不加名稱就全部跑。任何一步失敗，結束代碼是 1。不要和 `npm test` 同時跑，電腦太忙時 `gcd`、`watcher`、`rotation` 裡計時的測試會失敗。
