/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.28.3';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '「連線」頁籤的用量一定會列出「目前這 5 小時」；Claude 沒有回報數字時會直接寫明，不再整列不見',
];
