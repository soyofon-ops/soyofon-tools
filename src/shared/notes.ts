/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.26.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '一個子機器人可以有最多 5 個工作目錄，在「設定 → 子機器人」加',
  '可以選哪個是主要目錄，指令從那裡開始執行',
];
