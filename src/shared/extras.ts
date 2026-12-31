/** What the user has added to Claude Code on this computer. Only looked at, never changed. */
export type Source = { from: 'user' | 'claudeai' | 'managed' } | { from: 'plugin' | 'folder'; name: string };
export interface Mcp {
  name: string;
  state: 'on' | 'login' | 'failed' | 'waiting' | 'off' | /** Its project asks for a yes in Claude Code first. */ 'unsure';
  /** The site or the program it is. Never its arguments or headers, which may hold keys. */
  at: string;
  source: Source;
  tools: string[];
}
export interface Skill { name: string; about: string; source: Source }
export interface Plugin { name: string; version: string; on: boolean; about: string; market: string; /** Null while it is off: then nobody says. */ skills: number | null; mcps: number | null }
export interface Extras {
  busy: boolean;
  /** When this list came. Null: there is none yet. */
  at: number | null;
  failed: boolean;
  mcps: Mcp[];
  skills: Skill[];
  plugins: Plugin[];
  /** What could not be read this time, in words. */
  missed: string[];
}
export const NO_EXTRAS: Extras = { busy: false, at: null, failed: false, mcps: [], skills: [], plugins: [], missed: [] };

export const sourceName = (s: Source): string => (s.from === 'plugin' ? `Plugin：${s.name}` : s.from === 'folder' ? `只在 ${s.name} 目錄` : s.from === 'claudeai' ? 'claude.ai 連接器' : s.from === 'managed' ? '公司或學校設定' : '自己加的');

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown, most = 200): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, most) : '');

/** Whose something is, as Claude Code calls it. Null: it did not come from the user's setup. */
function sourceOf(v: unknown, folder: string | null): Source | null {
  if (v === 'project' || v === 'local') return folder === null ? null : { from: 'folder', name: folder };
  if (v === 'claudeai') return { from: 'claudeai' };
  if (v === 'managed' || v === 'enterprise' || v === 'policy' || v === 'policySettings') return { from: 'managed' };
  return v === 'sdk' || v === 'builtin' || v === 'bundled' ? null : { from: 'user' };
}
/** `plugin:name` or `name` parted into the plugin and the rest, for plugins that are there. */
function ofPlugin(name: string, plugins: string[]): [string, string] | null {
  const plugin = plugins.find((p) => name.startsWith(`${p}:`));
  return plugin === undefined ? null : [plugin, name.slice(plugin.length + 1)];
}

const STATES: Record<string, Mcp['state']> = { connected: 'on', 'needs-auth': 'login', failed: 'failed', pending: 'waiting', disabled: 'off' };
/** The site, or the program without its folder and without anything it is told. */
function placeOf(config: Raw): string {
  if (typeof config['url'] === 'string') try { return new URL(config['url']).host; } catch { return ''; }
  return str(config['command']).split(/[\\/]/).at(-1) ?? '';
}
/** `folder` is what the folder is called that was asked about, or null for what counts everywhere. */
export function readMcps(v: unknown, plugins: string[], folder: string | null): Mcp[] {
  return list(v).flatMap((m): Mcp[] => {
    const full = str(m['name']);
    if (!full) return [];
    const its = full.startsWith('plugin:') ? ofPlugin(full.slice(7), plugins) : null;
    const source: Source | null = its ? { from: 'plugin', name: its[0] } : sourceOf(m['source'] ?? m['scope'], folder);
    // a folder was only asked for what is its own
    if (!source || (folder !== null && source.from !== 'folder')) return [];
    return [{ name: its?.[1] ?? full.replace(/^claude\.ai /, ''), state: STATES[str(m['status'])] ?? 'waiting', at: placeOf(obj(m['config'])), source, tools: list(m['tools']).map((t) => str(t['name'], 80)).filter(Boolean) }];
  });
}
export function readSkills(v: unknown, plugins: string[], folder: string | null): Skill[] {
  return list(v).flatMap((s): Skill[] => {
    const full = str(s['name']);
    // what an MCP server offers is not a skill, and Claude Code's own are not the user's
    if (!full || s['builtin'] === true || full.startsWith('mcp__') || full.endsWith(' (MCP)')) return [];
    const its = ofPlugin(full, plugins);
    const told = str(s['description'], 2000);
    const ending = / \((user|project|local|managed)\)$/.exec(told);
    // earlier versions of Claude Code name the source only at the end of the description
    const from = s['source'] ?? ending?.[1];
    const source: Source | null = its ? { from: 'plugin', name: its[0] } : from === undefined ? null : sourceOf(from, folder);
    if (!source || (folder !== null && source.from !== 'folder')) return [];
    const about = ending ? told.slice(0, ending.index) : told;
    return [{ name: its?.[1] ?? full, about: its && about.startsWith(`(${its[0]}) `) ? about.slice(its[0].length + 3) : about, source }];
  });
}
/** `about` finds what a plugin says of itself. */
export function readPlugins(v: unknown, about: (path: string) => string): Plugin[] {
  const all = list(v).flatMap((p): Plugin[] => {
    const id = str(p['id']);
    const at = id.lastIndexOf('@');
    if (!id) return [];
    const version = str(p['version'], 40);
    return [{ name: at > 0 ? id.slice(0, at) : id, market: at > 0 ? id.slice(at + 1) : '', version: version === 'unknown' ? '' : version, on: p['enabled'] === true, about: str(about(typeof p['installPath'] === 'string' ? p['installPath'] : ''), 500), skills: null, mcps: null }];
  });
  // the same one can be installed for several projects
  return all.filter((p, i) => all.findIndex((x) => x.name === p.name && x.market === p.market && x.on === p.on) === i && (p.on || !all.some((x) => x.on && x.name === p.name && x.market === p.market)));
}
/** Those a project brings along that Claude Code did not speak of: it waits for a yes. */
export function unsure(file: unknown, told: Mcp[], folder: string): Mcp[] {
  return Object.entries(obj(obj(file)['mcpServers'])).filter(([name]) => str(name) && !told.some((m) => m.name === name)).map(([name, c]) => ({ name: str(name), state: 'unsure', at: placeOf(obj(c)), source: { from: 'folder', name: folder }, tools: [] }));
}
export const counted = (plugins: Plugin[], mcps: Mcp[], skills: Skill[]): Plugin[] => {
  const of = (all: { source: Source }[], name: string) => all.filter((x) => x.source.from === 'plugin' && x.source.name === name).length;
  return plugins.map((p) => (p.on ? { ...p, mcps: of(mcps, p.name), skills: of(skills, p.name) } : p));
};
