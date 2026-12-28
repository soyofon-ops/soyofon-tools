import type { Bot } from './secretary';

/** An @ that is being typed: where it stands in the text, and what came after it. */
export interface Mention { from: number; to: number; query: string }

/** The @ the caret is at the end of. Not one inside an address like me@example.com. */
export function mentionAt(text: string, caret: number): Mention | null {
  const m = /(?:^|[^A-Za-z0-9._%+-])[@＠]([^\s@＠]*)$/.exec(text.slice(0, caret));
  return m && { from: caret - m[1]!.length - 1, to: caret, query: m[1]! };
}

export const without = (text: string, m: Mention): string => text.slice(0, m.from) + text.slice(m.to);

/** Names that begin with it come first, then names that hold it, then what they are good at. */
export function search(bots: Bot[], query: string): Bot[] {
  const q = query.toLowerCase();
  if (!q) return bots;
  const rank = (b: Bot) => { const n = b.name.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : b.skill.toLowerCase().includes(q) ? 2 : 3; };
  return bots.map((b) => ({ b, r: rank(b) })).filter((x) => x.r < 3).sort((x, y) => x.r - y.r).map((x) => x.b);
}

export const toggled = (ids: string[], id: string): string[] => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
