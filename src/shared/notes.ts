/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.25.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '秘書能貼圖給你：網路上的圖，或子機器人工作目錄裡的圖，一次最多 5 張',
  '點圖可以放大、複製、另存，下面會寫出處',
  '桌面氣泡也看得到她貼的圖',
];
