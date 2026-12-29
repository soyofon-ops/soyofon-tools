/** The version these notes are for. The tests fail when it is not the one in package.json, so that no release keeps old notes. */
export const NOTES_OF = '0.24.0';
/**
 * What this version brings, in a few words each. It travels with the update and is shown before and after it.
 * Only what is new since the version before: every release replaces the whole list, it does not add to it.
 */
export const NOTES: string[] = [
  '點秘書時說的話會照個性換，每次不一樣，不再只有「我在聽」',
  '自己寫的個性，由 Claude 想一次專屬的招呼，存起來用',
];
