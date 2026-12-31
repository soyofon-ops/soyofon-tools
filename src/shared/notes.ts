/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.30.1';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '減傷軸：修正招式很多時，王的區塊佔滿畫面、看不到下面玩家的問題',
  '減傷軸：王的招式改成和減傷技能一樣高，寫名稱和傷害，不再寫幾個減傷',
  '減傷軸：王的招式名稱改用繁中服的翻譯，之前匯入的也會換；繁中服還沒有的保留英文',
];
