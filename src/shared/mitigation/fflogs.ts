import { JOBS, ROLES } from '../rotation/jobs';
import { isGiven, mitigationNamed } from './skills';
import type { Fight, Hit, Pulled } from './types';

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map(obj) : []);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** The report an address points at, and the fight in it. */
export function readAddress(text: string): { code: string; fight: number | 'last' | null } | null {
  const m = /^\s*(?:https?:\/\/)?(?:[a-z0-9-]+\.)?fflogs\.com\/reports\/((?:a:)?[A-Za-z0-9]{10,24})(?=$|[/?#\s])(\S*)\s*$/i.exec(text);
  if (!m) return null;
  const f = /[?#&]fight=(\d{1,5}|last)\b/.exec(m[2]!)?.[1];
  return { code: m[1]!, fight: f === 'last' ? 'last' : f ? Number(f) : null };
}

export const REPORT_QUERY = `query ($code: String!) { reportData { report(code: $code) {
  title startTime
  fights { id name encounterID difficulty kill bossPercentage startTime endTime }
} } }`;

export const FIGHT_QUERY = `query ($code: String!) { reportData { report(code: $code) {
  fights { id startTime endTime friendlyPlayers }
  masterData { actors { id name type subType petOwner } abilities { gameID name } }
} } }`;

/** `casts` are those of the players, `damage` is what they took. */
export const EVENTS_QUERY = (what: 'casts' | 'damage') => `query ($code: String!, $fight: Int!, $start: Float!, $end: Float!) { reportData { report(code: $code) {
  events(fightIDs: [$fight], dataType: ${what === 'casts' ? 'Casts' : 'DamageTaken'}, hostilityType: Friendlies, startTime: $start, endTime: $end, limit: 10000${what === 'damage' ? ', includeResources: true' : ''}) { data nextPageTimestamp }
} } }`;

const SAVAGE = 101;

/** Fights against a boss. Everything between them has no encounter. */
export function readFights(report: unknown): Fight[] {
  const r = obj(report);
  return list(r['fights']).filter((f) => num(f['encounterID']) > 0).map((f) => ({
    id: num(f['id']), boss: str(f['name']) || '沒有名稱', savage: num(f['difficulty']) === SAVAGE, kill: f['kill'] === true, left: typeof f['bossPercentage'] === 'number' ? f['bossPercentage'] : null,
    length: (num(f['endTime']) - num(f['startTime'])) / 1000, at: num(r['startTime']) + num(f['startTime']),
  }));
}

const ORDER = ROLES.flatMap((r) => r.jobs.map((j) => j.id));
const TANKS = ROLES[0]!.jobs.map((j) => j.id);
/** Never worth a card. */
const AUTO = new Set(['attack', 'autoattack', '攻擊', '攻击', '自動攻擊', '自动攻击', '攻撃', 'オートアタック']);
/** Hits of one attack that follow each other this closely are one. */
const TOGETHER = 1.5;

const abilityOf = (e: Raw, names: Map<number, string>): { id: number; name: string } => {
  const a = obj(e['ability']);
  const id = num(e['abilityGameID']) || num(a['guid']) || num(a['gameID']);
  return { id, name: names.get(id) || str(a['name']) };
};

const tenth = (t: number) => Math.round(t * 10) / 10;

/** The value that is there most often: some skills raise the full health for a while. */
function usual(values: number[]): number {
  const n = new Map<number, number>();
  for (const v of values) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

/** Turns the answers of FFLogs into who was there, what they used and what hit them. */
export function readFight(report: unknown, id: number, casts: unknown[], damage: unknown[]): Pulled {
  const r = obj(report);
  const fight = list(r['fights']).find((f) => f['id'] === id) ?? {};
  const start = num(fight['startTime']);
  const master = obj(r['masterData']);
  const names = new Map(list(master['abilities']).map((a) => [num(a['gameID']), str(a['name'])]));
  const actors = list(master['actors']);
  const there = new Set(Array.isArray(fight['friendlyPlayers']) ? fight['friendlyPlayers'] : []);
  const people = actors.filter((a) => !there.size || there.has(a['id'])).flatMap((a) => {
    const job = str(a['subType']).toLowerCase().replace(/[^a-z]/g, '');
    return Object.hasOwn(JOBS, job) ? [{ id: num(a['id']), name: str(a['name']), job, uses: [] as Pulled['people'][number]['uses'], full: [] as number[] }] : [];
  }).sort((a, b) => ORDER.indexOf(a.job) - ORDER.indexOf(b.job));
  const place = new Map(people.map((p, i) => [p.id, i]));
  const owner = new Map(actors.filter((a) => typeof a['petOwner'] === 'number').map((a) => [num(a['id']), num(a['petOwner'])]));
  const at = (e: Raw) => Math.max(0, (num(e['timestamp']) - start) / 1000);

  const pressed = casts.map(obj).filter((e) => e['type'] === 'cast');
  // a pet repeats what its owner pressed, so the owner comes first
  for (const own of [true, false]) for (const e of pressed) {
    const source = num(e['sourceID']);
    const p = people[place.get(own ? source : owner.get(source) ?? -1) ?? -1];
    const skill = p && mitigationNamed(p.job, abilityOf(e, names).name);
    if (!skill) continue;
    const t = tenth(at(e));
    if (!p.uses.some((u) => u.skill === skill && Math.abs(u.t - t) < (own ? 0.5 : 5))) {
      const to = isGiven(p.job, skill) ? place.get(num(e['targetID'])) : undefined;
      p.uses.push({ skill, t, ...(to === undefined ? {} : { to }) });
    }
  }

  // an attack is there twice: when it is worked out, which is when mitigation counts, and when it lands
  const all = damage.map(obj).filter((e) => !e['tick'] && place.has(num(e['targetID'])));
  const packet = (e: Raw) => `${num(e['packetID'])}/${num(e['targetID'])}/${abilityOf(e, names).id}`;
  const planned = new Map(all.filter((e) => e['type'] === 'calculateddamage' && e['packetID']).map((e) => [packet(e), at(e)]));
  const landed = all.some((e) => e['type'] === 'damage') ? all.filter((e) => e['type'] === 'damage') : all.filter((e) => e['type'] === 'calculateddamage');
  const events = landed.map((e) => ({ e, t: (e['packetID'] ? planned.get(packet(e)) : undefined) ?? at(e), who: place.get(num(e['targetID']))!, ability: abilityOf(e, names) })).sort((a, b) => a.t - b.t);

  const groups: { ability: number; name: string; t: number; last: number; taken: (number | null)[] }[] = [];
  const open = new Map<number, (typeof groups)[number]>();
  for (const { e, t, who, ability } of events) {
    const full = num(obj(e['targetResources'])['maxHitPoints']) || num(e['maxHitPoints']);
    if (full) people[who]!.full.push(full);
    if (AUTO.has(ability.name.toLowerCase().replace(/[\s-]/g, '')) || owner.has(num(e['sourceID'])) || place.has(num(e['sourceID']))) continue;
    let g = open.get(ability.id);
    if (!g || t - g.last > TOGETHER) {
      g = { ability: ability.id, name: ability.name || '招式', t, last: t, taken: people.map(() => null) };
      groups.push(g);
      open.set(ability.id, g);
    }
    g.last = t;
    g.taken[who] = (g.taken[who] ?? 0) + num(e['amount']) + num(e['overkill']);
  }
  const hits = groups.map((g): Omit<Hit, 'id'> => {
    const hit = g.taken.flatMap((n, i) => (n === null ? [] : [{ n, tank: TANKS.includes(people[i]!.job) }]));
    const tank = hit.every((h) => h.tank);
    // everyone in a party gets about the same, but one tank may get far more than the other
    const amount = tank ? Math.max(...hit.map((h) => h.n)) : hit.reduce((sum, h) => sum + h.n, 0) / hit.length;
    return { t: tenth(g.t), name: g.name, kind: tank ? 'tank' : 'aoe', damage: Math.round(amount), taken: g.taken };
  });
  return {
    length: Math.max(1, (num(fight['endTime']) - start) / 1000),
    people: people.map((p) => ({ name: p.name, job: p.job, hp: usual(p.full), uses: p.uses.sort((a, b) => a.t - b.t) })),
    hits,
  };
}

/** Puts people on the eight places: tanks and healers first, and everyone else after them. Those who do not fit are left out. */
export function seats(jobs: string[]): (number | null)[] {
  const role = (job: string) => Math.min(2, ROLES.findIndex((r) => r.jobs.some((j) => j.id === job)));
  const out: (number | null)[] = Array(8).fill(null);
  const rest: number[] = [];
  jobs.forEach((job, i) => {
    const free = [[0, 1], [2, 3], [4, 5, 6, 7]][role(job)]!.find((s) => out[s] === null);
    if (free === undefined) rest.push(i); else out[free] = i;
  });
  for (const i of rest) { const free = out.indexOf(null); if (free >= 0) out[free] = i; }
  return out;
}
