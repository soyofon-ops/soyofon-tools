/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.29.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '秘書設定多了「擴充功能」頁籤，可以看這台電腦的 Claude Code 設定了哪些 MCP、Skill、Plugin',
  '看得到 MCP 有沒有連上、有哪些工具，Skill 的說明和來源，Plugin 的版本和有沒有開啟',
  '子機器人工作目錄裡的 MCP 和 Skill 也會列出，並標出是哪個目錄',
];
