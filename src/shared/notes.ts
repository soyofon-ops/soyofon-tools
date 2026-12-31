/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.29.4';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '排軸器：刪掉自訂技能後按復原，視窗不會再變成空白',
  '排軸器：把能力技拖到已經有 5 個的 GCD 時會留在原位，不會重開後不見',
  '排軸器：刪掉循環起點的忍術時，循環不會往前多包一個 GCD',
  '黑魔道士：崩潰一律用 800 MP，MP 不會再變成負的',
];
