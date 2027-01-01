import type { Mitigation } from './skills';
import type { Hit, Timeline, Use } from './types';

export type Kit = Mitigation[];
/** The mitigation of all eight, in their order. */
export type Kits = Kit[];

export const SLOTS = ['坦克 1', '坦克 2', '治療 1', '治療 2', '輸出 1', '輸出 2', '輸出 3', '輸出 4'];
/** Below this share of the full health the number turns yellow. */
export const LOW = 0.4;
/** Fewer than this over a hit is worth a word. */
export const FEW = 2;

export const clock = (t: number) => { const s = Math.floor(t + 1e-6); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const tenThousands = (n: number) => `${(n / 10000).toFixed(1)} 萬`;

/** Reads 1:23, 83 or 1:23.5. */
export function readClock(text: string): number | null {
  const m = /^\s*(?:(\d{1,2})[:：])?(\d{1,4}(?:\.\d+)?)\s*$/.exec(text);
  if (!m || (m[1] && Number(m[2]) >= 60)) return null;
  const t = Number(m[1] ?? 0) * 60 + Number(m[2]);
  return t <= 3600 ? t : null;
}

const of = (kits: Kits, u: Use) => kits[u.who]!.find((m) => m.id === u.skill);

/** The mitigation that is up when it hits, each effect once. What only protects one person says nothing about a hit on everyone. */
export function coverOf(tl: Timeline, hit: Hit, kits: Kits): { use: Use; skill: Mitigation }[] {
  const seen = new Set<string>();
  return tl.uses.toSorted((a, b) => a.t - b.t).flatMap((use) => {
    const skill = of(kits, use);
    if (!skill || use.t > hit.t || hit.t >= use.t + skill.lasts) return [];
    if (skill.reach !== 'party' && hit.kind === 'aoe') return [];
    if (skill.reach === 'self' && hit.taken[use.who] == null) return [];
    if (use.to !== undefined && hit.kind === 'tank' && hit.taken[use.to] == null) return [];
    if (seen.has(skill.group)) return [];
    seen.add(skill.group);
    return [{ use, skill }];
  });
}

/** Every mitigation that is up at a moment, and for how many seconds more. */
export const openAt = (tl: Timeline, t: number, kits: Kits): { use: Use; skill: Mitigation; rest: number }[] => tl.uses.flatMap((use) => {
  const skill = of(kits, use);
  return skill && use.t <= t && t < use.t + skill.lasts ? [{ use, skill, rest: use.t + skill.lasts - t }] : [];
}).sort((a, b) => a.use.t - b.use.t);

/** The attack that came last at a moment. Before the first one it is the first. Expects them in order. */
export const reached = (hits: Hit[], t: number): Hit | undefined => hits.findLast((h) => h.t <= t) ?? hits[0];

/** What is left of a full health bar after the hit. Null where nothing is known. */
export function leftAfter(tl: Timeline, hit: Hit | undefined, who: number): number | null {
  const m = tl.team[who]!;
  if (!m.job || !m.hp) return null;
  return Math.max(0, m.hp - (hit?.taken[who] ?? 0));
}

/** When each use could have been made at the earliest, for uses that share a cooldown. */
function readyTimes(times: number[], recast: number, charges: number): number[] {
  let full = -Infinity;
  return times.map((t) => {
    const ready = full - (charges - 1) * recast;
    full = Math.max(full, t) + recast;
    return ready;
  });
}
const EPS = 0.05;

/** Why a skill cannot be put there, or null. `moving` is the use that is being moved. */
export function whyNot(tl: Timeline, kits: Kits, who: number, id: string, t: number, moving?: string): string | null {
  const kit = kits[who]!;
  const skill = kit.find((m) => m.id === id);
  if (!skill) return '這個職業沒有這個技能。';
  const others = tl.uses.filter((u) => u.who === who && u.id !== moving);
  const pool = others.filter((u) => of(kits, u)?.pool === skill.pool).map((u) => u.t).sort((a, b) => a - b);
  const at = pool.filter((x) => x <= t).length;
  const now = readyTimes([...pool.slice(0, at), t, ...pool.slice(at)], skill.recast, skill.charges);
  if (t < now[at]! - EPS) return `${skill.name}在 ${clock(Math.ceil(now[at]!))} 才冷卻好。`;
  // a log may already hold presses that look too early, and those are not the fault of this one
  const before = readyTimes(pool, skill.recast, skill.charges);
  const late = pool.findIndex((x, i) => i >= at && x < now[i + 1]! - EPS && x >= before[i]! - EPS);
  if (late >= 0) return `放在這裡，${clock(pool[late]!)} 那次${skill.name}會來不及冷卻。`;
  const { needs } = skill;
  if (needs) {
    const from = others.filter((u) => u.skill === needs.id && u.t <= t + EPS && t <= u.t + needs.within + EPS).map((u) => u.t).sort((a, b) => a - b).at(-1);
    if (from === undefined) return `要先用${needs.name}，${needs.within} 秒內才能用${skill.name}。`;
    if (others.filter((u) => u.skill === id && u.t >= from && u.t <= from + needs.within).length >= needs.times) return `這次${needs.name}之後的${skill.name}已經用過了。`;
  }
  return null;
}

/** Puts a skill right before a hit, or says why that does not work. */
export function placeBefore(tl: Timeline, kits: Kits, who: number, id: string, hit: Hit): { t: number } | { why: string } {
  let why = '';
  for (const early of [2, 1, 0]) {
    const t = Math.max(0, Math.round((hit.t - early) * 10) / 10);
    const no = t <= hit.t ? whyNot(tl, kits, who, id, t) : '太早了。';
    if (!no) return { t };
    why = no;
  }
  return { why };
}

/** Gives a place another job. Only the mitigation both jobs have stays. */
export function changeJob(tl: Timeline, who: number, job: string | null, kit: Kit): { timeline: Timeline; kept: string[]; lost: number } {
  const mine = tl.uses.filter((u) => u.who === who);
  const stay = mine.filter((u) => kit.some((m) => m.id === u.skill));
  return {
    timeline: { ...tl, team: tl.team.map((m, i) => (i === who ? { ...m, job } : m)), uses: tl.uses.filter((u) => u.who !== who || stay.includes(u)) },
    kept: [...new Set(stay.map((u) => kit.find((m) => m.id === u.skill)!.name))],
    lost: mine.length - stay.length,
  };
}

/** Rows for the cards of the boss, so that none lies over another. */
export function stack(times: number[], width: number): number[] {
  const ends: number[] = [];
  return times.map((x) => {
    const free = ends.findIndex((e) => e <= x);
    const row = free < 0 ? ends.length : free;
    ends[row] = x + width;
    return row;
  });
}
