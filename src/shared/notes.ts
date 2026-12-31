/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.29.2';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '用量頁看得出 Ultra 方案（原本的 Max 20x）：這個方案沒有 5 小時限制，會直接寫明，不再顯示「沒有數字」',
];
