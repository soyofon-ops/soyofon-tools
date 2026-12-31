/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.31.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '減傷軸：單體減傷會寫是給誰的，點技能可以改對象',
  '減傷軸：從 FFLogs 匯入時自動帶入單體減傷的對象；之前匯入的要重新匯入，或自己點選',
  '減傷軸：打坦克的招式，只算給到那位坦克的單體減傷',
  '減傷軸：王的招式超過 3 行時用捲軸，隨時看得到',
];
