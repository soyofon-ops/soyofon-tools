/** A talk the user had with Claude Code elsewhere on this computer: in the terminal, an editor or the desktop app. */
export interface TalkLine { id: string; title: string; /** The folder it was about. */ folder: string; branch: string | null; at: number }
/** What was said, with the steps in between told in a few words. */
export type TalkPart = { type: 'me' | 'claude'; text: string } | { type: 'steps'; steps: string[] };
export interface TalkView { id: string; parts: TalkPart[]; /** How many parts came before these. */ before: number }

export const folderName = (p: string): string => p.split(/[\\/]/).filter(Boolean).at(-1) ?? p;
/** The talks that have all the words in their title or folder. */
export function findTalks(all: TalkLine[], words: string, folder: string | null): TalkLine[] {
  const w = words.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((t) => (folder === null || t.folder === folder) && w.every((x) => `${t.title} ${folderName(t.folder)}`.toLowerCase().includes(x)));
}
