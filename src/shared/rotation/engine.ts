import type { Gauge, JobRules, Now, Skill, SkillId, SkillSet, Step } from './types';

export const LOCK = 0.7;
/** After a cast the next press works almost at once. */
export const CAST_LOCK = 0.1;
/** A full gauge is only worth a word once this much of the next filling is lost. */
const GAUGE_WASTE = 3;
const EPS = 0.004;
/** The locks are estimates, so a GCD that would come this little late is called on time. */
export const CLOSE = 0.05;

/** Skills are written as @id in `text`, so they can be shown as pictures. */
export interface Problem {
  i: number;
  /** Which ability after that GCD, when it is about one. */
  j?: number;
  kind: 'combo' | 'recast' | 'needs' | 'clip' | 'gauge';
  /** Works in the game, but gives something away. */
  hint?: boolean;
  id?: SkillId;
  /** The skill it waits for. */
  by?: SkillId;
  text: string;
  /** Seconds still missing. */
  wait?: number;
}
export interface Used { t: number; /** When this charge began to come back, and when it is back. */ from: number; end: number; i: number }
export interface Row {
  i: number; id: SkillId; t: number; end: number;
  /** What it is at that moment, if it turns into another skill. */
  as?: SkillId;
  /** Cast time that is left after haste and instant casts. */
  cast: number;
  recast: number;
  abilities: { id: SkillId; j: number; t: number; lock: number; bad: boolean }[];
  /** Seconds left before the next GCD, and seconds it comes late. */
  room: number; clip: number;
  /** What the gauges hold after this GCD and its abilities. */
  gauges: Record<string, number>;
}
export interface Result { rows: Row[]; uses: Record<SkillId, Used[]>; problems: Problem[]; total: number }

const cut = (n: number) => Math.floor(n * 100 + 1e-6) / 100;
const up = (n: number) => (Math.ceil(n * 100 - 0.01) / 100).toFixed(2);

class Level {
  count: number;
  /** When it is gone, for a status with a time. */
  until = Infinity;
  private grown = 0;
  private last: number | null = null;
  private lost = 0;
  /** The GCD at which it was full and began to lose, and what was lost before. */
  private full: { i: number; lost: number } | null = null;
  readonly rule: Gauge;
  constructor(rule: Gauge) { this.rule = rule; this.count = rule.start ?? 0; if (this.count && rule.lasts) this.until = rule.lasts; }
  start(t: number) { this.last ??= t; }
  to(t: number, i: number) {
    const { every, max } = this.rule;
    if (t > this.until + EPS) { this.count = 0; this.until = Infinity; }
    if (!every || this.last === null || t <= this.last) return;
    let span = t - this.last;
    this.last = t;
    while (this.count < max && span > 0) {
      const step = Math.min(span, every - this.grown);
      this.grown += step;
      span -= step;
      if (this.grown >= every - 1e-9) { this.grown = 0; this.count++; }
    }
    if (span > 0) { this.full ??= { i, lost: this.lost }; this.lost += span; }
  }
  give(n: number, t: number) {
    const { lasts, stretch, max } = this.rule;
    if (lasts) this.until = stretch && this.count ? Math.min(t + stretch, this.until + lasts) : t + lasts;
    this.count = Math.min(max, this.count + n);
  }
  take(n: number) { this.count = Math.max(0, this.count - n); if (!this.count) this.until = Infinity; }
  /** Seconds until there are n, if time alone brings them. */
  wait(n: number): number | undefined { return this.rule.every && Math.max(0, (n - this.count) * this.rule.every - this.grown); }
  /** Where and how long it stood full, once that is over. */
  wasted(end: boolean): { i: number; seconds: number } | null {
    if (!this.full || (this.count >= this.rule.max && !end)) return null;
    const out = { i: this.full.i, seconds: this.lost - this.full.lost };
    this.full = null;
    return out.seconds >= GAUGE_WASTE ? out : null;
  }
}

/** A use long before the pull. */
const LONG_AGO: Used = { t: -Infinity, from: -Infinity, end: -Infinity, i: -1 };

/** What never changes during a calculation. Finding it anew for every step of every plan would take most of the time. */
interface Known { hastes: SkillId[]; cuts: SkillId[]; instants: SkillId[]; waivers: SkillId[]; bars: SkillId[]; givers: Record<string, SkillId[]> }
const known = new WeakMap<SkillSet, Known>();
function lookUp(skills: SkillSet): Known {
  let k = known.get(skills);
  if (!k) {
    const having = (what: (s: Skill) => unknown) => Object.keys(skills).filter((id) => what(skills[id]!));
    k = { hastes: having((s) => s.haste), cuts: having((s) => s.cut), instants: having((s) => s.instant), waivers: having((s) => s.waives), bars: having((s) => s.bars), givers: {} };
    for (const [id, s] of Object.entries(skills)) for (const g of Object.keys({ ...s.gain, ...s.skipGain })) (k.givers[g] ??= []).push(id);
    known.set(skills, k);
  }
  return k;
}

export function calculate(steps: Step[], gcd: number, skills: SkillSet, rules: JobRules = {}): Result {
  const rows: Row[] = [];
  const uses: Record<SkillId, Used[]> = {};
  /** The same by cooldown, which several skills can share. */
  const timers: Record<SkillId, Used[]> = {};
  const problems: Problem[] = [];
  const { hastes, cuts, instants, waivers, bars, givers } = lookUp(skills);
  const levels: Record<string, Level> = {};
  for (const [id, rule] of Object.entries(rules.gauges ?? {})) levels[id] = new Level(rule);
  const all = Object.entries(levels);
  const shown = all.filter(([, l]) => !l.rule.hidden);
  const briefs = all.filter(([, l]) => l.rule.brief);
  const quick = all.filter(([, l]) => l.rule.haste).map(([, l]) => l);
  const base = rules.base ?? 2.5;
  const spent = new Set<Used>();
  let t = 0;
  let before: SkillId | null = null;

  const last = (id: SkillId): Used | undefined => uses[id]?.at(-1) ?? (rules.before?.includes(id) ? LONG_AGO : undefined);
  const active = (id: SkillId, at: number): Used | undefined => { const u = last(id); return u && at - u.t <= (skills[id]!.lasts ?? 0) ? u : undefined; };
  /** Takes up an effect that only counts for the next skill. */
  const take = (ids: SkillId[], at: number): boolean => ids.some((k) => { const u = active(k, at); if (!u || spent.has(u)) return false; spent.add(u); return true; });
  const has = (id: string) => (levels[id]?.count ?? 0) > 0;
  /** Uses statuses up, and gives what comes with the last one. */
  const use = (id: string, n: number, at: number) => { const l = levels[id]!; const had = l.count; l.take(n); if (had && !l.count) for (const [x, k] of Object.entries(l.rule.then ?? {})) levels[x]!.give(k, at); };
  const start = (id: SkillId, at: number, seconds: number, i: number): Used => {
    const line = (timers[skills[id]!.pool ?? id] ??= []);
    const from = Math.max(at, line.at(-1)?.end ?? at);
    const u = { t: at, from, end: from + seconds, i };
    line.push(u);
    return u;
  };
  const now = (at: number, i: number, by?: string): Now => ({
    t: at, first: i === 0, ...(by ? { by } : {}),
    n: (id) => levels[id]!.count,
    left: (id) => (levels[id]!.count ? levels[id]!.until - at : 0),
    set: (id, n) => { const l = levels[id]!; l.count = 0; l.until = Infinity; if (n > 0) l.give(n, at); },
    add: (id, n) => { if (n < 0) use(id, -n, at); else levels[id]!.give(n, at); },
    hold: (id, seconds) => { const u = { t: at, from: at, end: at + seconds, i }; (timers[skills[id]!.pool ?? id] ??= []).push(u); },
  });

  const missing = (id: SkillId, s: Skill, at: number, i: number, fast?: string): { text: string; by?: SkillId } | null => {
    if (s.turns) {
      const mine = last(id);
      const other = last(s.turns);
      if (mine && (!other || mine.t > other.t)) return { by: s.turns, text: `@${id} 和 @${s.turns} 要輪流用` };
    }
    for (const o of rules.only ?? []) if (has(o.status) && !o.allow.includes(id)) return { by: givers[o.status]?.[0], text: `@${id} ${o.words}不能用` };
    for (const [g, n] of Object.entries({ ...s.want, ...s.cost })) {
      const { rule, count } = levels[g]!;
      if (!rule.hidden || count >= n) continue;
      const by = givers[g];
      return { by: by?.[0], text: `@${id} 現在沒有「${rule.name}」${by && by.length < 4 ? `，要先用 ${by.map((x) => `@${x}`).join(' 或 ')}` : ''}` };
    }
    for (const g of s.without ?? []) if (has(g)) return { text: `@${id} 在「${levels[g]!.rule.name}」的時候不能用` };
    const own = s.when?.(now(at, i, fast));
    if (own) return { text: `@${id} ${own}` };
    if (s.needs) {
      const { id: by, within, until } = s.needs;
      const source = last(by);
      const times = s.needs.times ?? 1;
      if (!source || at - source.t > within + EPS) return { by, text: within === Infinity ? `@${id} 要先用 @${by}` : `@${id} 要在 @${by} 之後 ${within} 秒內用` };
      if (until && (last(until)?.t ?? -Infinity) > source.t) return { by, text: `@${id} 在 @${until} 之後就沒了，要等下一次 @${by}` };
      if ((uses[id] ?? []).filter((u) => u.t > source.t).length >= times) return { by, text: `@${id} 每次 @${by} 只能用 ${times} 次` };
    }
    if (s.bank && (uses[s.bank.id] ?? []).length < ((uses[id] ?? []).length + 1) * s.bank.per) return { by: s.bank.id, text: `@${id} 要先打 ${s.bank.per} 次 @${s.bank.id}` };
    for (const k of bars) if (skills[k]!.bars!.includes(id) && active(k, at)) return { by: k, text: `@${id} 在 @${k} 的 ${skills[k]!.lasts} 秒內不能用` };
    return null;
  };

  /** Seconds until a charge is back. */
  const waiting = (id: SkillId, s: Skill, at: number): number => {
    const u = timers[s.pool ?? id] ?? [];
    const n = s.charges ?? 1;
    const own = u.length >= n ? u[u.length - n]!.end - at : 0;
    return Math.max(own, s.turns ? (last(s.turns)?.end ?? at) - at : 0);
  };

  /** Pays for a skill and takes in what it gives. */
  const pay = (id: SkillId, s: Skill, at: number, i: number, combo: boolean, add: (p: Omit<Problem, 'i' | 'j'>) => void, fast?: string): boolean => {
    const free = take(waivers.filter((k) => skills[k]!.waives!.includes(id)), at);
    const covered = !!s.paidBy && has(s.paidBy);
    let short = false;
    for (const [g, cost] of Object.entries({ ...s.want, ...s.cost })) {
      const { rule, count } = levels[g]!;
      if (free || rule.hidden || count >= cost || (covered && s.cost?.[g])) continue;
      short = true;
      const wait = levels[g]!.wait(cost);
      const by = wait === undefined && (givers[g]?.length ?? 9) < 4 ? givers[g]! : [];
      add({ kind: 'gauge', id, wait, ...(by[0] ? { by: by[0] } : {}), text: wait !== undefined ? `@${id} 還沒有${rule.name}，再 ${up(wait)} 秒才有` : `@${id} 還差 ${cost - count} ${rule.unit}${rule.name}${by.length ? `，要先用 ${by.map((x) => `@${x}`).join(' 或 ')}` : ''}` });
    }
    if (short) return false;
    if (covered && !free) use(s.paidBy!, 1, at);
    for (const [g, n] of Object.entries(s.cost ?? {})) if (levels[g]!.rule.hidden || (!free && !covered)) use(g, n, at);
    for (const g of s.clears ?? []) levels[g]!.take(Infinity);
    for (const g of s.drops ?? []) {
      const l = levels[g]!;
      if (l.count) add({ kind: 'gauge', hint: true, id, text: `還有 ${l.count} ${l.rule.unit}${l.rule.name}，用了 @${id} 就沒了` });
      l.take(Infinity);
    }
    const give = (what: Record<string, number>) => {
      for (const [g, n] of Object.entries(what)) {
        const l = levels[g]!;
        const over = l.count + n - l.rule.max;
        if (over > 0 && !l.rule.quiet) add({ kind: 'gauge', hint: true, id, text: `${l.rule.name}還有 ${l.count} ${l.rule.unit}，先用掉再用 @${id}，不然會浪費 ${over} ${l.rule.unit}` });
        l.give(n, at);
      }
    };
    const sum: Record<string, number> = combo ? { ...s.gain } : {};
    if (covered && !free) for (const [g, n] of Object.entries(s.paidGain ?? {})) sum[g] = (sum[g] ?? 0) + n;
    for (const [g, what] of Object.entries(s.eats ?? {})) if (has(g)) { use(g, 1, at); for (const [x, n] of Object.entries(what)) sum[x] = (sum[x] ?? 0) + n; }
    give(sum);
    s.effect?.(now(at, i, fast));
    for (const [k, seconds] of Object.entries(s.quickens ?? {})) for (const u of timers[skills[k]!.pool ?? k] ?? []) if (u.end > at) { u.end -= seconds; if (u.from > at) u.from -= seconds; }
    return true;
  };

  // a plan that begins with that 忍術 itself, or one for the same status, has it written down: it was not used twice
  const opener = skills[steps.find((x) => !skills[x.g]?.part)?.g ?? ''];
  const written = !!opener?.lead && !!rules.prepull?.some(({ id }) => Object.keys(skills[id]!.gain ?? {}).some((g) => opener.gain?.[g]));
  for (const { id, ago } of written ? [] : rules.prepull ?? []) {
    const s = skills[id]!;
    if (s.recast || s.cool) start(id, -ago, s.cool ?? s.recast!, -1);
    for (const [g, n] of Object.entries(s.gain ?? {})) levels[g]!.give(n, -ago);
  }

  steps.forEach((step, i) => {
    const s = skills[step.g]!;
    const add = (p: Omit<Problem, 'i'>) => problems.push({ i, ...p });
    for (const [, l] of all) l.to(t, i);
    let rate = 1;
    for (const h of hastes) if (active(h, t)) rate *= 1 - skills[h]!.haste!;
    for (const l of quick) if (l.count) rate *= 1 - l.rule.haste!;
    for (const [g, by] of Object.entries(s.hasteBy ?? {})) if (has(g)) rate *= 1 - by;
    // only a few skills ask, and making this for every GCD would cost a fifth of the time
    const at0 = s.recastOf || s.uncooled || s.shows ? now(t, i) : null;
    let recast = (at0 && s.recastOf?.(at0)) ?? s.recast ?? cut(((gcd * (s.span ?? base)) / base) * rate);
    let cast = s.cast ? cut(((s.cast * gcd) / base) * rate) : 0;
    if (cast && s.castOf) cast = cut(s.castOf(now(t, i), cast));
    if (cast) for (const k of cuts) if (active(k, t)) cast = Math.max(0, cut(cast - skills[k]!.cut!));
    const fast = cast ? s.fast?.find(has) : undefined;
    if (fast) { cast = 0; use(fast, 1, t); if (s.span && s.span > base) recast = cut(gcd * rate); }
    if (cast && take(instants, t)) cast = 0;

    const skip = s.skip?.find(has);
    const combo = !s.after || !!skip || s.after.includes(before ?? '');
    if (!combo) add({ kind: 'combo', id: step.g, text: `@${step.g} 接不上，前一招要是 ${s.after!.map((x) => `@${x}`).join(' 或 ')}` });
    if (before && s.notAfter?.includes(before)) add({ kind: 'combo', id: step.g, text: `@${step.g} 在 @${before} 之後會變成別招` });
    if (!s.free) before = step.g;
    const spare = s.spares?.find(has);
    const cools = !!s.cool && !spare && !(at0 && s.uncooled?.(at0));
    const as = at0 ? s.shows?.(at0) : undefined;
    const late = cools ? waiting(step.g, s, t) : 0;
    // an ability that lifts the charges is only worth a word if it could be used just before
    const lift = late > EPS && s.freedBy && waiting(s.freedBy, skills[s.freedBy]!, t - LOCK) <= EPS ? s.freedBy : undefined;
    if (late > EPS) add({ kind: 'recast', id: step.g, wait: late, ...(lift ? { by: lift } : {}), text: `@${step.g} 還差 ${up(late)} 秒才轉好${lift ? `，或前面先用 @${lift}` : ''}` });
    const lack = missing(step.g, s, t, i, fast);
    if (lack) add({ kind: 'needs', id: step.g, ...lack });

    if (i === 0) for (const [, l] of all) { l.start(cast); l.to(t, i); }
    for (const [g, l] of briefs) if (!s.cost?.[g] && !s.want?.[g] && !s.keeps?.includes(g)) l.take(Infinity);
    if (skip && !s.eats?.[skip]) use(skip, 1, t);
    if (spare) use(spare, 1, t);
    if (pay(step.g, s, t, i, combo, add, fast)) {
      if (cast) for (const [g, n] of Object.entries(s.casted ?? {})) levels[g]!.give(n, t + cast);
      if (skip) for (const [g, n] of Object.entries(s.skipGain ?? {})) levels[g]!.give(n, t);
    }
    (uses[step.g] ??= []).push(cools ? start(step.g, t, s.cool!, i) : { t, from: t, end: t + (s.lasts ?? 0), i });

    let at = t + (cast ? cast + CAST_LOCK : s.lock ?? LOCK);
    const next = Math.max(t + recast, at);
    const row: Row = { i, id: step.g, ...(as ? { as } : {}), t, cast, recast, abilities: [], room: 0, clip: 0, end: next, gauges: {} };
    step.o.forEach((id, j) => {
      const k = skills[id]!;
      const lock = k.lock ?? LOCK;
      let bad = false;
      for (const [, l] of all) l.to(at, i);
      const wait = waiting(id, k, at);
      if (wait > EPS) { bad = true; add({ j, kind: 'recast', id, wait, text: `@${id} 還差 ${up(wait)} 秒才轉好` }); }
      const why = missing(id, k, at, i);
      if (why) { if (!bad) add({ j, kind: 'needs', id, ...why }); bad = true; }
      // what cannot be used neither pays nor gives anything. One that only comes too early still does: that is one mistake, not many
      if (!why && !pay(id, k, at, i, true, (p) => add({ j, ...p }))) bad = true;
      (uses[id] ??= []).push(start(id, at, k.recast ?? 0, i));
      row.abilities.push({ id, j, t: at, lock, bad });
      at += lock;
    });
    for (const [id, level] of shown) {
      row.gauges[id] = level.count;
      const w = level.wasted(i === steps.length - 1);
      if (w) problems.push({ i: w.i, kind: 'gauge', hint: true, text: `${level.rule.name}滿 ${level.rule.max} ${level.rule.unit}後放了 ${w.seconds.toFixed(1)} 秒沒用，會少拿${level.rule.name}` });
    }
    row.room = next - at;
    if (at - next > CLOSE) { row.clip = at - next; add({ kind: 'clip', text: `插太多能力技，下一個 GCD 會晚 ${row.clip.toFixed(2)} 秒` }); }
    row.end = next + row.clip;
    t = row.end;
    rows.push(row);
  });
  problems.sort((a, b) => a.i - b.i);
  return { rows, uses, problems, total: t };
}

/** Group buffs, as most groups use them: first at 5 s, then every two minutes. */
export const RAID = { first: 5, every: 120, lasts: 20 };

export const copySteps = (steps: Step[]): Step[] => steps.map((x) => ({ g: x.g, o: [...x.o] }));

/** Moves every ability that is not ready yet to the next GCD that can take it. Those that fit nowhere are dropped. */
export function pushLater(steps: Step[], gcd: number, skills: SkillSet, rules: JobRules = {}): Step[] {
  let p = copySteps(steps);
  const movable = (x: Problem) => !x.hint && (x.j !== undefined || x.kind === 'clip');
  for (let n = 0; n < 400; n++) {
    const r = calculate(p, gcd, skills, rules);
    const b = r.problems.find(movable);
    if (!b) break;
    const j = b.kind === 'clip' ? p[b.i]!.o.length - 1 : b.j!;
    const id = p[b.i]!.o.splice(j, 1)[0]!;
    // before that moment it cannot be ready, so those GCDs need no try
    let ready = r.rows[b.i]!.abilities[j]!.t + (b.kind === 'clip' ? 0 : b.wait ?? 0);
    for (let k = b.i + 1; k < p.length; k++) {
      const row = r.rows[k]!;
      if (p[k]!.o.length > 1 || row.end < ready - 1 || row.room + 0.1 < (skills[id]!.lock ?? LOCK)) continue;
      const q = copySteps(p);
      q[k]!.o.push(id);
      const tried = calculate(q.slice(0, k + 1), gcd, skills, rules);
      const still = tried.problems.find((x) => x.i === k && movable(x));
      if (!still) { p = q; break; }
      if (still.kind === 'recast' && still.id === id) ready = tried.rows[k]!.t + still.wait!;
    }
  }
  return p;
}

export function clock(t: number, digits = 0): string {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${digits ? rest.toFixed(digits).padStart(3 + digits, '0') : String(Math.floor(rest)).padStart(2, '0')}`;
}
