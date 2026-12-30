/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.28.1';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '在氣泡同意新增、修改子機器人或排程前，看得到完整內容，太長時可以往下捲',
  '同一次回覆裡有提醒或圖片時，對話視窗的確認按鈕也會出現',
  '用 @ 選了子機器人，又剛好改過它的設定時，修改不會再一直被退回',
  '用說的修改子機器人時，做事方式原本的分段會留著',
  '子機器人看 Git 紀錄時，不會執行專案自己設定的外部程式',
];
