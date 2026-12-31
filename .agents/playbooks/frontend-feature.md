---
extends: feature
when: 新增或修改前端功能（頁面、元件、互動、樣式），不是修正壞掉的行為。
---

# 前端開發

步驟以 pstack 的 Feature 為準，這裡只補上前端要多做的事。測試驗證交給同一個資料夾的 `frontend-verify.md`。

## 進度回報

有 `mcp__flow-band__set_step` 工具時，用 `flow: "feature"` 回報五個步驟：1 追蹤現況、2 設計、3 實作、4 測試驗證、5 整理提交。開始時回報 `active`，達到完成條件才回報 `done`。沒有這個工具就略過回報，流程照走。

## 變更

- **In** "Trace the affected subsystem." 〔1 追蹤現況〕從使用者的入口追到畫面：路由、元件、狀態、資料來源，以及會用到的共用元件和設計變數。有設計稿就一起讀，並列出設計稿沒交代的狀態。完成條件：列出受影響的入口、檔案和共用元件的使用處。
- **In** "`architect` for the shape." 〔2 設計〕先定資料形狀，再定元件。互斥的畫面狀態（載入、空、錯誤、完成）用一個型別表示，不用多個布林值拼湊。能沿用現有元件就不新增。只有做出來才能判斷的選擇，照 pstack 的 Prototype 做小樣比較，不要停下來問。
- **In** "Write the throughput checkpoint as four todo items." 〔2 設計〕共用元件、設計變數和型別屬於先做的部分，完成後才分頭做各個畫面。完成條件：資料形狀、元件分工和四項 checkpoint 都已寫下，並列出「怎樣算完成」，每一項都是使用者看得到的結果。
- **In** "Delegate code-writing to a subagent" 〔3 實作〕任務說明附上第 2 步的資料形狀和完成清單，並要求：
  - 顏色、間距和字級使用專案的設計變數。
  - 改到共用元件時，逐一確認第 1 步列出的使用處。
  - 測試檢查使用者看得到的行為，不檢查內部實作。
  - 完成條件：主代理已讀過差異，專案現有的型別檢查、lint 和測試都通過。
- **Before** "Verify on the matching surface." 先執行 `deslop` 和 `no-comments` 並處理結果，讓驗證的對象就是要提交的程式碼。
- **In** "Verify on the matching surface." 〔4 測試驗證〕打開 `frontend-verify.md`，以第 2 步的完成清單為範圍，照它的「由其他流程呼叫」執行。結果是 `FAIL` 時，把這一步回報為 `failed`，退回「實作」；如果是形狀本身不對，退回「設計」。
- **In** "Rebase into small, ordered commits." 〔5 整理提交〕每個 commit 都要能獨立通過檢查。rebase 後的程式碼和驗證時不同，就重跑「測試驗證」。
- **In** "If the design is contested, `interrogate` before shipping." 〔5 整理提交〕沒有爭議就寫 `skip:` 和原因。審查結果需要改程式碼時，退回「實作」。完成條件：commit 已整理好，審查結果已處理或寫明略過原因。
- **Replace** "Run **Opening a PR**." 不執行，在待辦寫 `skip: 流程停在整理提交`。改成向使用者回報：commit 所在的分支和清單、做了什麼、驗證結論和證據位置，以及還沒決定的事。

## 流程到這裡結束

「整理提交」是最後一步，成果是本機的 commit。不推送、不開 PR、不合併、不部署，也不要在結尾詢問要不要做。這一條優先於 pstack 的自主執行規則。使用者之後另外要求時，才當成新的工作處理。

發送團隊訊息和更新票務之前，先給使用者看內容並得到同意。
