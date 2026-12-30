/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.28.2';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '子機器人超過三個時，對話視窗左側的清單改用捲動，不會再擠到下面的按鈕',
];
