/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.30.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '新增 FF14 減傷軸：先選關卡、再選紀錄，每個關卡可以存很多份',
  '減傷軸：貼 FFLogs 網址就能匯入一場，可以全部 8 人或只選幾個人，滿血量可以自己改',
  '減傷軸：每一招寫出傷害和減傷數，點招式會看到每個人打完剩多少血，不到四成變黃色',
  '減傷軸：點技能或拖到軸上來排，冷卻還沒好會擋下來；匯入的紀錄也能改職業、招式和減傷',
  '設定的「FF14 排軸」改叫「FF14」，多了總覽，排軸器、減傷軸和 FFLogs 金鑰都在這裡',
];
