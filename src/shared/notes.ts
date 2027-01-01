/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.32.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '減傷軸：可以像影片一樣播放，有從頭開始和 1、2、4 倍速，空白鍵是播放和暫停',
  '減傷軸：點或拖上方的時間就能選一個時間，下面列出那時開著的減傷和剩下的秒數',
  '減傷軸：選好時間再點技能，會放到那個時間',
];
