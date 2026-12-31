/** What the user has added to Claude Code on this computer. Only looked at, never changed. */
export type Source = { from: 'user' | 'claudeai' | 'managed' } | { from: 'plugin' | 'folder'; name: string };
export interface Mcp {
  name: string;
  state: 'on' | 'login' | 'failed' | 'waiting' | 'off';
  /** The site or the program it is. Never its arguments or headers, which may hold keys. */
  at: string;
  source: Source;
  tools: string[];
}
export interface Skill { name: string; about: string; source: Source }
export interface Plugin { name: string; version: string; on: boolean; about: string; market: string; skills: number; mcps: number }
export interface Extras {
  busy: boolean;
  /** When this list came. Null: there is none yet. */
  at: number | null;
  failed: boolean;
  mcps: Mcp[];
  skills: Skill[];
  plugins: Plugin[];
}
export const NO_EXTRAS: Extras = { busy: false, at: null, failed: false, mcps: [], skills: [], plugins: [] };

export const sourceName = (s: Source): string => (s.from === 'plugin' ? `Plugin：${s.name}` : s.from === 'folder' ? `只在 ${s.name} 目錄` : s.from === 'claudeai' ? 'claude.ai 連接器' : s.from === 'managed' ? '公司或學校設定' : '自己加的');
