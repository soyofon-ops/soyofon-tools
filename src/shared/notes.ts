/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.28.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '跟秘書說一聲就能新增子機器人：她先擬好名稱、專長和做事方式給你看，你同意才會新增',
  '現有的子機器人也能用說的改，例如「小研以後都用表格回答」，會列出原本和改成什麼讓你決定',
  '需要看檔案的子機器人，新增時由你選工作目錄，一開始只看不改',
];
