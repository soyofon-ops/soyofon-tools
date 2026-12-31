import { skillsOf } from '../rotation/file';
import { JOBS } from '../rotation/jobs';
import { casterRole, meleeRole, tankRole } from '../rotation/jobs/roles';
import type { JobEdits, Skill, SkillSet } from '../rotation/types';

/** Whom it protects: everyone, only the one who uses it, or one person that is chosen. */
export type Reach = 'party' | 'self' | 'one';
interface Entry extends Partial<Pick<Skill, 'lasts' | 'needs'>> {
  reach: Reach;
  /** Only one of the same group counts. */
  group?: string;
  /** English names of what stands in its place at lower levels, as logs of older fights have them. */
  was?: string[];
}
export interface Mitigation {
  id: string; name: string; mark: string; reach: Reach; recast: number; lasts: number; charges: number;
  /** Skills with the same pool share their cooldown. */
  pool: string;
  needs?: { id: string; name: string; within: number; times: number };
  group: string;
}

const party: Entry = { reach: 'party' };
const self: Entry = { reach: 'self' };
const one: Entry = { reach: 'one' };
const tank = { reprisal: party, rampart: self };

/** What counts as mitigation: less damage taken, less damage dealt by the enemy, shields and invulnerability.
    Checked on the pages of the Traditional Chinese server, 2026-12-30. Times and cooldowns come from the skills of the planner. */
const MITIGATIONS: Record<string, Record<string, Entry>> = {
  paladin: { veil: party, passage: party, ...tank, guardian: { ...self, was: ['Sentinel'] }, bulwark: self, sheltron: { ...self, was: ['Sheltron'] }, intervention: one, cover: one, hallowed: self },
  warrior: { shake: party, ...tank, damnation: { ...self, was: ['Vengeance'] }, bloodwhetting: { ...self, was: ['Raw Intuition'] }, nascent: one, holmgang: self },
  darkknight: { missionary: party, ...tank, vigil: { ...self, was: ['Shadow Wall'] }, mind: self, night: one, oblation: one, living: self },
  gunbreaker: { light: party, ...tank, nebula: { ...self, was: ['Nebula'] }, camouflage: self, corundum: { ...one, was: ['Heart of Stone'] }, superbolide: self },
  whitemage: { temperance: party, caress: party, benison: one, aquaveil: one },
  scholar: { soil: party, illumination: { ...party, was: ['Seraphic Illumination'] }, expedient: party, concitation: { ...party, was: ['Succor'] }, accession: party, consolation: party, adlo: one, manifestation: one },
  astrologian: { collective: { ...party, lasts: 5 }, neutral: party, sunsign: party, exaltation: one, intersection: one, bole: one },
  sage: { kerachole: { ...party, group: 'chole' }, panhaima: party, holos: party, eprognosis2: { ...party, was: ['Eukrasian Prognosis'] }, taurochole: { ...one, group: 'chole' }, haima: one, ediagnosis: one },
  monk: { feint: party, roe: self },
  dragoon: { feint: party },
  ninja: { feint: party, shade: self },
  samurai: { feint: party, tengentsu: { ...self, was: ['Third Eye'] } },
  reaper: { feint: party, crest: self },
  viper: { feint: party },
  bard: { troubadour: { ...party, group: 'ranged' } },
  machinist: { tactician: { ...party, group: 'ranged' }, dismantle: party },
  dancer: { samba: { ...party, group: 'ranged' } },
  blackmage: { addle: party, manaward: self },
  summoner: { addle: party, aegis: self },
  redmage: { addle: party, barrier: party },
  pictomancer: { addle: party, tempera: self, grassa: { ...party, needs: { id: 'tempera', within: 10 } } },
};

/** Role abilities, which look the same whoever uses them. */
export const ROLE_SKILLS = ['reprisal', 'rampart', 'feint', 'addle'];
const roles: SkillSet = { ...tankRole, ...meleeRole, ...casterRole };

/** The skills of the planner. It leaves out the role abilities of some jobs, which are needed here. */
export function skillsFor(job: string, edits?: Record<string, JobEdits>): SkillSet {
  const skills = skillsOf(JOBS[job]!, edits?.[job]);
  for (const id of Object.keys(MITIGATIONS[job]!)) skills[id] ??= roles[id]!;
  return skills;
}

/** Whether somebody is chosen to receive it. */
export const isGiven = (job: string, skill: string): boolean => MITIGATIONS[job]?.[skill]?.reach === 'one';

export const isMitigation = (job: string, skill: string): boolean => !!MITIGATIONS[job] && Object.hasOwn(MITIGATIONS[job], skill);

/** The mitigation of a job, with the values the user changed in the planner. */
export function mitigationsOf(job: string | null, edits?: Record<string, JobEdits>): Mitigation[] {
  const data = job ? JOBS[job] : undefined;
  if (!data) return [];
  const skills = skillsFor(data.id, edits);
  const mine = MITIGATIONS[data.id]!;
  return Object.entries(mine).map(([id, e]) => {
    const s = skills[id]!;
    const needs = e.needs ?? s.needs;
    return {
      id, name: s.name, mark: s.mark, reach: e.reach,
      recast: s.recast ?? s.cool ?? data.sample.gcd, lasts: e.lasts ?? s.lasts ?? 0, charges: s.charges ?? 1,
      pool: s.pool ?? id, group: e.group ?? id,
      // what it needs is only checked if it can stand on the timeline too
      ...(needs && mine[needs.id] ? { needs: { id: needs.id, name: skills[needs.id]!.name, within: needs.within, times: needs.times ?? 1 } } : {}),
    };
  });
}

const key = (x: string) => x.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');

/** The mitigation a cast in a log stands for, by its name in Traditional or Simplified Chinese or English. */
export function mitigationNamed(job: string, name: string): string | null {
  const k = key(name);
  if (!k) return null;
  if (!MITIGATIONS[job]) return null;
  const skills = skillsFor(job);
  for (const [id, e] of Object.entries(MITIGATIONS[job])) {
    const s = skills[id]!;
    if ([s.name, s.en, s.cn, ...(e.was ?? [])].some((n) => n && key(n) === k)) return id;
  }
  return null;
}
