import { JOBS } from './jobs';
import type { Hit, JobData, JobEdits, Plan, RotationFile, Skill, SkillEdit, SkillSet, Step } from './types';

export const MIN_GCD = 1.5;
export const MAX_GCD = 3.5;
/** After one GCD. */
export const MOST_ABILITIES = 5;
const MAX_STEPS = 600;
/** 2: every 印 of a ninja is a GCD of its own. */
const VERSION = 2;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, d: string, max = 40) => (typeof v === 'string' ? [...v].slice(0, max).join('') : d);
const num = (v: unknown, d: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** Safe as a file name. Some of the ids have capitals in them. */
export const isSkillId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]{1,60}$/.test(v);

export const noEdits = (): JobEdits => ({ changed: {}, own: {} });

const MOST = { cast: 20, recast: 600, cool: 600, lasts: 600, lock: 5 } as const;

function cleanEdit(v: unknown): SkillEdit {
  const e = obj(v);
  const out: SkillEdit = {};
  if (typeof e['name'] === 'string' && e['name'].trim()) out.name = text(e['name'], '', 12);
  for (const k of ['cast', 'recast', 'cool', 'lasts', 'lock'] as const) if (typeof e[k] === 'number') out[k] = num(e[k], 0, 0, MOST[k]);
  return out;
}

function cleanEdits(v: unknown, job: JobData): JobEdits {
  const e = obj(v);
  const out = noEdits();
  for (const [id, x] of Object.entries(obj(e['changed']))) {
    const c = cleanEdit(x);
    if (job.skills[id] && Object.keys(c).length) out.changed[id] = c;
  }
  for (const [id, x] of Object.entries(obj(e['own']))) {
    if (!/^own-[a-z0-9-]+$/.test(id)) continue;
    const s = cleanEdit(x);
    const name = s.name ?? '新技能';
    const kind: Skill['kind'] = obj(x)['kind'] === 'gcd' ? 'gcd' : 'ability';
    out.own[id] = { ...s, name, mark: [...name][0]!, kind, ...(kind === 'gcd' ? { tone: 'third' as const } : { recast: s.recast ?? 60 }) };
  }
  return out;
}

/** The skills of a job as the user has them: built in, with their own values over them, then their own skills. */
export function skillsOf(job: JobData, edits: JobEdits | undefined): SkillSet {
  const out: SkillSet = {};
  for (const [id, s] of Object.entries(job.skills)) out[id] = { ...s, ...edits?.changed[id] };
  return { ...out, ...edits?.own };
}

export function cleanSteps(v: unknown, skills: SkillSet): Step[] {
  return list(v).slice(0, MAX_STEPS).flatMap((x) => {
    const g = obj(x)['g'];
    if (typeof g !== 'string' || skills[g]?.kind !== 'gcd') return [];
    return [{ g, o: list(obj(x)['o']).filter((id): id is string => typeof id === 'string' && skills[id]?.kind === 'ability').slice(0, MOST_ABILITIES) }];
  });
}

/** Writes a plan of an older version in the skills of today. `at` says where each GCD went, first and last. */
function upgrade(steps: unknown[], old: Record<string, string[]>): { steps: unknown[]; at: [number, number][] } {
  const out: unknown[] = [];
  const at = steps.map((x): [number, number] => {
    const g = obj(x)['g'];
    const now = typeof g === 'string' && Object.hasOwn(old, g) ? old[g]! : null;
    const from = out.length;
    if (now) now.forEach((id, i) => out.push({ g: id, o: i === now.length - 1 ? obj(x)['o'] : [] })); else out.push(x);
    return [from, out.length - 1];
  });
  return { steps: out, at };
}

function cleanHit(v: unknown): Hit[] {
  const h = obj(v);
  if (typeof h['t'] !== 'number' || !Number.isFinite(h['t'])) return [];
  const kind = (['aoe', 'tank', 'away'] as const).find((k) => k === h['kind']) ?? 'aoe';
  return [{ t: num(h['t'], 0, 0, 3600), d: num(h['d'], 4, 0.5, 600), kind, name: text(h['name'], '', 16) }];
}

export const firstGcd = (skills: SkillSet) => Object.keys(skills).find((k) => skills[k]!.kind === 'gcd')!;

/** A plan from before a skill was deleted, without that skill. */
export function fitPlan(plan: Plan, skills: SkillSet): Plan {
  const steps = cleanSteps(plan.steps, skills);
  if (!steps.length) steps.push({ g: firstGcd(skills), o: [] });
  const last = steps.length - 1;
  return { ...plan, steps, loop: [Math.min(plan.loop[0], last), Math.min(plan.loop[1], last)] };
}

export function samplePlan(job: JobData, id: string): Plan {
  return { ...structuredClone(job.sample), id, job: job.id };
}

export function cleanFile(v: unknown): RotationFile {
  const f = obj(v);
  const edits: Record<string, JobEdits> = {};
  for (const job of Object.values(JOBS)) edits[job.id] = cleanEdits(obj(f['edits'])[job.id], job);
  const before = num(f['version'], 1, 1, VERSION) < 2;
  // their times were those of the 印 and the 忍術 together
  if (before) for (const job of Object.values(JOBS)) for (const id of Object.keys(job.old ?? {})) delete edits[job.id]!.changed[id];

  const plans: Plan[] = [];
  const ids = new Set<string>();
  for (const x of list(f['plans'])) {
    const p = obj(x);
    const job = JOBS[String(p['job'])];
    if (!job || typeof p['id'] !== 'string' || ids.has(p['id'])) continue;
    const skills = skillsOf(job, edits[job.id]);
    const newer = before && job.old ? upgrade(list(p['steps']), job.old) : null;
    const steps = cleanSteps(newer?.steps ?? p['steps'], skills);
    if (!steps.length) steps.push({ g: firstGcd(skills), o: [] });
    const last = steps.length - 1;
    const [a, b] = list(p['loop']).map((n, i) => { const k = Math.round(num(n, 0, 0, MAX_STEPS)); return Math.min(last, newer?.at[k]?.[i ? 1 : 0] ?? k); });
    ids.add(p['id']);
    plans.push({ id: p['id'], job: job.id, name: text(p['name'], '未命名'), gcd: Math.round(num(p['gcd'], 2.5, MIN_GCD, MAX_GCD) * 100) / 100, steps, loop: [Math.min(a ?? 0, b ?? 0), Math.max(a ?? 0, b ?? 0)], hits: list(p['hits']).flatMap(cleanHit).slice(0, 200) });
  }
  const current: Record<string, string> = {};
  for (const job of Object.values(JOBS)) {
    const mine = plans.filter((p) => p.job === job.id);
    if (!mine.length) { const p = samplePlan(job, `${job.id}-sample`); plans.push(p); mine.push(p); }
    const want = obj(f['current'])[job.id];
    current[job.id] = mine.some((p) => p.id === want) ? (want as string) : mine[0]!.id;
  }
  const view = obj(f['view']);
  return {
    version: VERSION,
    job: JOBS[String(f['job'])] ? String(f['job']) : 'whitemage',
    plans, current, edits,
    view: { zoom: num(view['zoom'], 44, 24, 90), cooldowns: flag(view['cooldowns'], true), raid: flag(view['raid'], true), boss: flag(view['boss'], false) },
  };
}

/** Finds the skill a picture belongs to by its file name: Traditional, Simplified or English. */
export function matchPicture(file: string, skills: SkillSet): string | null {
  const key = (x: string) => x.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/^(技能|icon|文件|file)[:：_ -]*/, '').replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
  const wanted = key(file);
  if (!wanted) return null;
  return Object.keys(skills).find((id) => [skills[id]!.name, skills[id]!.en, skills[id]!.cn].some((n) => n && key(n) === wanted)) ?? null;
}
