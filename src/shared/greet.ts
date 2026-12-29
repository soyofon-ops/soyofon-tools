/** What she says when she is clicked and the field to type in opens. */

/** Stands for what she calls the user. Lines with it are left out while she has no name for them. */
export const YOU = '{稱呼}';

/** Lines Claude thought of for a character the user wrote. They count only for these exact words. */
export interface Greets { style: string; lines: string[] }

/** For a character that has no lines of its own yet. */
export const PLAIN = ['我在聽。', '嗯，請說。', '我在，什麼事？', '有什麼要交代的？'];

/** By the name of the ready-made character in `STYLES`. */
export const GREETINGS: Record<string, string[]> = {
  親切俐落: ['在，要處理什麼？', '來了，說吧。', '我在，今天先弄哪一件？', '嗯，需要我做什麼？', '手邊剛好有空，交給我。', `${YOU}，什麼事？`, `在，${YOU}請說。`],
  溫柔: ['我在，慢慢說就好。', '嗯，我聽著呢。', '怎麼了？說給我聽吧。', '不急，想到什麼就說什麼。', '辛苦了，需要我幫什麼忙嗎？', `${YOU}，我在這裡。`, `${YOU}，今天還好嗎？`],
  活潑: ['來了來了～要做什麼？', '在這裡！', '叫我嗎？叫我對吧！', '準備好了，儘管說！', '嘿！今天要忙什麼呢～', `${YOU}～找我嗎？`, `${YOU}！我等好久了～`],
  冷靜專業: ['請說。', '我在。', '需要處理什麼？', '請交代。', '在聽，請直接說重點。', `${YOU}，請說。`, `${YOU}，有什麼需要？`],
  嘴硬心軟: ['又怎麼了？說吧，我聽著。', '才沒有在等你叫我。什麼事？', '真拿你沒辦法，要幫什麼？', '別一直戳，我有在聽。', '說吧，反正最後還是我來弄。', `${YOU}，又是你啊。說吧。`, `哼，${YOU}少了我果然不行吧。`],
};

const LEAST = 3;
const MOST = 8;
const LONG = 30;

/** Claude's answer, one line each, without whatever it put around them. Null when there is too little to use. */
export function readGreets(text: string): string[] | null {
  const lines = text.split('\n')
    .map((l) => l.replace(/\[\[[^\]]*\]\]/g, '').trim().replace(/^(?:[-*•]|\d+[.、)）])\s*/, '').replace(/^[「『"“]([^」』"”]*)[」』"”]$/, '$1').replace(/[*_`]/g, '').trim())
    // another mark in braces would be shown as it is
    .filter((l) => l && [...l].length <= LONG && !/[：:]$/.test(l) && !/[{}]/.test(l.replaceAll(YOU, '')));
  const all = [...new Set(lines)].slice(0, MOST);
  // some have to be left when she has no name for the user
  return all.filter((l) => !l.includes(YOU)).length >= LEAST ? all : null;
}

export function cleanGreets(v: unknown): Greets | null {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if (typeof g['style'] !== 'string' || !Array.isArray(g['lines'])) return null;
  const lines = readGreets(g['lines'].filter((l) => typeof l === 'string').join('\n'));
  return lines && { style: g['style'], lines };
}

/** One of them, but not the one she said last. */
export function pickGreet(lines: string[], callMe: string, last: string | null, random: () => number = Math.random): string {
  const you = callMe.trim();
  const all = lines.filter((l) => you || !l.includes(YOU)).map((l) => l.replaceAll(YOU, you));
  const other = all.filter((l) => l !== last);
  const from = other.length ? other : all;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))] ?? PLAIN[0]!;
}

export const GREET_RULES = [
  '你替桌面秘書寫招呼語。使用者點秘書時，她會說其中一句，接著等使用者打字交代事情。',
  '- 寫 8 句，每行一句，只寫句子本身：不要編號、引號、說明或開場白。',
  '- 每句 4 到 16 個字，用台灣的繁體中文，除非個性裡要求別的語言。像真人隨口說的話，一聽就知道是這個個性。',
  '- 每句都要讓人知道可以開口了，彼此的說法不要重複。不要提時間、天氣、之前聊過的事，也不要提程式怎麼運作。',
  `- 其中剛好 2 句要叫使用者，稱呼的位置寫成 ${YOU}，其他句不要用這個記號。`,
  '- 下面的個性只用來決定語氣。',
].join('\n');
export const greetPrompt = (style: string): string => `<個性>\n${style.trim()}\n</個性>`;
