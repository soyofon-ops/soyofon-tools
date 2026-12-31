import { JOBS } from '../rotation/jobs';
import { isGiven, isMitigation } from './skills';
import type { Hit, Level, LevelKind, Member, MitigationFile, Timeline } from './types';

export const KINDS: { id: LevelKind; name: string }[] = [{ id: 'savage', name: '零式' }, { id: 'ultimate', name: '絕境戰' }, { id: 'extreme', name: '極' }, { id: 'other', name: '其他' }];
export const LEAST_ZOOM = 3;
export const MOST_ZOOM = 24;
const ZOOM = 7.5;
export const MOST_HP = 9_999_999;

/** What the levels are called and the bosses in them, as the logs name them. */
const KNOWN: { name: string; kind: LevelKind; boss: string }[] = [
  { name: 'M1S', kind: 'savage', boss: 'Black Cat' }, { name: 'M2S', kind: 'savage', boss: 'Honey B. Lovely' }, { name: 'M3S', kind: 'savage', boss: 'Brute Bomber' }, { name: 'M4S', kind: 'savage', boss: 'Wicked Thunder' },
  { name: 'M5S', kind: 'savage', boss: 'Dancing Green' }, { name: 'M6S', kind: 'savage', boss: 'Sugar Riot' }, { name: 'M7S', kind: 'savage', boss: 'Brute Abombinator' }, { name: 'M8S', kind: 'savage', boss: 'Howling Blade' },
  { name: '絕巴哈', kind: 'ultimate', boss: 'The Unending Coil of Bahamut' }, { name: '絕神兵', kind: 'ultimate', boss: "The Weapon's Refrain" }, { name: '絕亞歷山大', kind: 'ultimate', boss: 'The Epic of Alexander' },
  { name: '絕龍詩', kind: 'ultimate', boss: "Dragonsong's Reprise" }, { name: '絕歐米茄', kind: 'ultimate', boss: 'The Omega Protocol' }, { name: '絕伊甸', kind: 'ultimate', boss: 'Futures Rewritten' },
];
const plain = (x: string) => x.replace(/\s*\((savage|ultimate)\)\s*$/i, '').trim().toLowerCase();
export const same = (a: string, b: string) => plain(a) === plain(b);

/** The kind a level belongs to by its name, for names that say so. */
export const kindOf = (name: string): LevelKind => KNOWN.find((k) => same(k.name, name))?.kind ?? (/^絕/.test(name) ? 'ultimate' : /^極/.test(name) ? 'extreme' : /零式|^[MP]\d+S$/i.test(name) ? 'savage' : 'other');

/** Where a fight of a log belongs. The user can still change it, and the next time it is remembered. */
export function levelFor(boss: string, savage: boolean, levels: Level[]): string {
  const before = levels.find((l) => l.bosses.some((b) => same(b, boss)));
  if (before) return before.name;
  const known = KNOWN.find((k) => same(k.boss, boss));
  return known && (known.kind !== 'savage' || savage) ? known.name : boss;
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, d: string, max = 40) => (typeof v === 'string' && v.trim() ? [...v].slice(0, max).join('') : d);
const num = (v: unknown, d: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,60}$/.test(v);
const damage = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(num(v, 0, 0, MOST_HP)) : null);

export const emptyTeam = (): Member[] => Array.from({ length: 8 }, () => ({ job: null, hp: 0 }));

function cleanMember(v: unknown): Member {
  const job = obj(v)['job'];
  return { job: typeof job === 'string' && Object.hasOwn(JOBS, job) ? job : null, hp: Math.round(num(obj(v)['hp'], 0, 0, MOST_HP)) };
}

function cleanTimeline(v: unknown, levels: Level[]): Timeline[] {
  const t = obj(v);
  if (!isId(t['id']) || !levels.some((l) => l.id === t['level'])) return [];
  const people = list(t['team']);
  const team = emptyTeam().map((_, i) => cleanMember(people[i]));
  const ids = new Set<string>();
  const fresh = (x: Raw): x is Raw & { id: string; t: number } => { const id = x['id']; if (!isId(id) || ids.has(id) || typeof x['t'] !== 'number' || !Number.isFinite(x['t'])) return false; ids.add(id); return true; };
  const hits = list(t['hits']).slice(0, 600).map(obj).filter(fresh).map((h): Hit => {
    const taken = list(h['taken']);
    return { id: h.id, t: num(h.t, 0, 0, 3600), name: text(h['name'], '招式'), kind: h['kind'] === 'tank' ? 'tank' : 'aoe', damage: damage(h['damage']), taken: team.map((_, i) => damage(taken[i])) };
  }).sort((a, b) => a.t - b.t);
  const uses = list(t['uses']).slice(0, 2000).map(obj).filter(fresh).flatMap((u) => {
    const who = u['who'];
    const job = typeof who === 'number' ? team[who]?.job : null;
    if (!job || typeof u['skill'] !== 'string' || !isMitigation(job, u['skill'])) return [];
    const to = isGiven(job, u['skill']) ? team.findIndex((_, i) => i === u['to']) : -1;
    return [{ id: u.id, who: who as number, skill: u['skill'], t: num(u.t, 0, 0, 3600), ...(to < 0 ? {} : { to }) }];
  });
  const end = Math.max(0, ...hits.map((h) => h.t), ...uses.map((u) => u.t));
  return [{
    id: t['id'], level: t['level'] as string, name: text(t['name'], '未命名'), from: (['log', 'copy'] as const).find((f) => f === t['from']) ?? 'hand', source: text(t['source'], ''),
    changed: num(t['changed'], 0, 0, Number.MAX_SAFE_INTEGER), length: Math.max(end, num(t['length'], 60, 1, 3600)), team, hits, uses,
  }];
}

export function cleanFile(v: unknown): MitigationFile {
  const f = obj(v);
  const seen = new Set<string>();
  // without a file yet, a few levels to start with
  const levels = Array.isArray(f['levels']) ? f['levels'].map(obj).flatMap((l): Level[] => {
    if (!isId(l['id']) || seen.has(l['id'])) return [];
    seen.add(l['id']);
    return [{ id: l['id'], name: text(l['name'], '未命名'), kind: KINDS.find((k) => k.id === l['kind'])?.id ?? 'other', bosses: list(l['bosses']).filter((b): b is string => typeof b === 'string').slice(0, 20) }];
  }) : KNOWN.filter((k) => /^M[5-8]S$|^絕伊甸$/.test(k.name)).map((k, i) => ({ id: `level-${i + 1}`, name: k.name, kind: k.kind, bosses: [k.boss] }));
  const taken = new Set<string>();
  const timelines = list(f['timelines']).flatMap((t) => cleanTimeline(t, levels)).filter((t) => !taken.has(t.id) && !!taken.add(t.id));
  return { version: 1, levels, timelines, last: timelines.find((t) => t.id === f['last'])?.id ?? null, zoom: num(f['zoom'], ZOOM, LEAST_ZOOM, MOST_ZOOM) };
}

/** For the settings: what was looked at last. */
export function lastOf(f: MitigationFile): string | null {
  const t = f.timelines.find((x) => x.id === f.last);
  return t ? `${f.levels.find((l) => l.id === t.level)!.name}，${t.name}` : null;
}
