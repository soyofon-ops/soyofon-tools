/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.27.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '對話視窗左邊多了「提醒」：所有提醒都列在一起，看得到還剩多久，可以修改或取消。按「新對話」後也找得到',
  '在「提醒」裡可以自己新增，不用跟秘書說，也不會用到 Claude 用量',
  '對話視窗左邊的「子機器人」按鈕移到子機器人清單的正下方',
];
