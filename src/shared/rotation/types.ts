export type SkillId = string;

export interface Skill {
  /** Name on the Traditional Chinese server, and the other names an imported picture may carry. */
  name: string;
  en?: string;
  cn?: string;
  /** One character for the plain block that stands in for a picture. */
  mark: string;
  kind: 'gcd' | 'ability';
  /** Colour group of a GCD tile. */
  tone?: 'main' | 'second' | 'third';
  /** Cast time at a 2.50 s GCD. It shortens together with the GCD. */
  cast?: number;
  /** Abilities: recast in seconds. GCD skills: a fixed recast instead of the GCD in use. */
  recast?: number;
  /** Recast that follows the GCD but is longer or shorter, as it is at the job's own GCD (`base`). */
  span?: number;
  /** GCD skills with a cooldown of their own beside the GCD. */
  cool?: number;
  /** Shares cooldown and charges with this skill. */
  pool?: SkillId;
  /** While one of these statuses is up it is used up instead of a charge. */
  spares?: string[];
  charges?: number;
  /** Shares its cooldown with this skill, and the two take turns. */
  turns?: SkillId;
  /** How long its effect lasts. */
  lasts?: number;
  /** Seconds after pressing before the next press works, delay to the server included. */
  lock?: number;
  /** Strengthens the player or the group, drawn in violet. */
  buff?: boolean;
  /** Combo: the GCD skill before it has to be one of these. */
  after?: SkillId[];
  /** Does not break a combo. */
  free?: boolean;
  /** Turns into another spell right after one of these. */
  notAfter?: SkillId[];
  /** Usable `times` times (once unless said, Infinity for no limit) within some seconds after another skill, and no longer after `until`. */
  needs?: { id: SkillId; within: number; times?: number; until?: SkillId };
  /** Usable once for every `per` uses of a GCD skill. */
  bank?: { id: SkillId; per: number };
  /** Shortens casts and recasts while it lasts, 0.2 for 20 %. */
  haste?: number;
  /** The next spell with a cast time has none. */
  instant?: boolean;
  /** Seconds off every cast while it lasts. */
  cut?: number;
  /** What it takes from gauges and statuses, and what it puts into them. */
  cost?: Record<string, number>;
  gain?: Record<string, number>;
  /** Status that pays the gauges in `cost` instead, one of it for each use. */
  paidBy?: string;
  /** What it gives when it was paid that way. */
  paidGain?: Record<string, number>;
  /** Has to be there, but is not used up. */
  want?: Record<string, number>;
  /** Must not be there. */
  without?: string[];
  /** Statuses that make it instant. The first one there is used up. */
  fast?: string[];
  /** What it gives if it really was cast. */
  casted?: Record<string, number>;
  /** Statuses that stand for the combo, one of them for each use, and what the skill gives then on top. */
  skip?: string[];
  skipGain?: Record<string, number>;
  /** Uses one up if it is there, and gives this for it. */
  eats?: Record<string, Record<string, number>>;
  /** Shorter cast and recast while a status is up. */
  hasteBy?: Record<string, number>;
  /** Ends these. */
  clears?: string[];
  /** Ends these too, and what was left of them is a loss worth a word. */
  drops?: string[];
  /** Statuses that are gone with the next GCD, but not with this one. */
  keeps?: string[];
  /** Only a part of a longer press, as a 印 is of a 忍術: it stays with what follows it. */
  part?: boolean;
  /** The parts that have to come before it and are still missing. Null if it cannot follow those that are there. */
  lead?: (parts: SkillId[]) => SkillId[] | null;
  /** After this ability so many parts belong together by themselves. */
  run?: number;
  /** Seconds off the cooldown of other skills. */
  quickens?: Record<SkillId, number>;
  /** For rules of one job only: why it cannot be used, its cast time, and what it changes. */
  when?: (now: Now) => string | null;
  castOf?: (now: Now, cast: number) => number;
  recastOf?: (now: Now) => number;
  /** With this ability before it, it needs no charge. */
  freedBy?: SkillId;
  /** This use takes no charge. */
  uncooled?: (now: Now) => boolean;
  /** The skill it is at that moment, whose picture it then carries. */
  shows?: (now: Now) => SkillId | undefined;
  effect?: (now: Now) => void;
  /** The next one of these skills costs nothing. */
  waives?: SkillId[];
  /** These cannot be used while it lasts. */
  bars?: SkillId[];
  /** A condition the plan cannot check, in words. */
  note?: string;
}

/** The gauges and statuses at one moment. */
export interface Now {
  t: number;
  /** The first GCD of the fight. */
  first: boolean;
  /** The status that made it instant. */
  by?: string;
  n: (id: string) => number;
  /** Seconds a status still lasts. */
  left: (id: string) => number;
  set: (id: string, count: number) => void;
  add: (id: string, count: number) => void;
  /** Starts the cooldown of a skill as if it had so much left. */
  hold: (id: SkillId, seconds: number) => void;
}

/** A gauge on screen, or, if hidden, a status. */
export interface Gauge {
  name: string;
  /** For the heading of its row, where only four characters fit. */
  short?: string;
  /** Measure word. */
  unit: string;
  max: number;
  /** Fills by one every so many seconds of combat. */
  every?: number;
  start?: number;
  tone: 'cool' | 'warm';
  /** Running over is normal and not worth a word. */
  quiet?: boolean;
  hidden?: boolean;
  /** Is gone so long after it was last given. */
  lasts?: number;
  /** Giving it again adds to the time that is left, up to so many seconds. */
  stretch?: number;
  /** Shortens casts and recasts while it is up. */
  haste?: number;
  /** Is gone with the next GCD. */
  brief?: boolean;
  /** What comes when the last one is used up. */
  then?: Record<string, number>;
}

/** What the calculation needs to know about a job beside its skills. */
export interface JobRules {
  gauges?: Record<string, Gauge>;
  /** Heading of the row of dots, if not the name of its first gauge. */
  dotsName?: string;
  /** Used long before the pull: what follows them is there from the start, and they are ready again. */
  before?: SkillId[];
  /** Used so many seconds before the pull. */
  prepull?: { id: SkillId; ago: number }[];
  /** The GCD at which `cast` and `span` are written down. */
  base?: number;
  /** While the status is up only these can be used. */
  only?: { status: string; allow: SkillId[]; words: string }[];
}

export type SkillSet = Record<SkillId, Skill>;

/** Data of one job in one mode, kept apart from the program so a game update only changes this. */
export interface JobData extends JobRules {
  id: string;
  name: string;
  mode: 'standard';
  /** Server and patch the numbers were checked against. */
  source: string;
  gcdWord: string;
  skills: SkillSet;
  /** GCD skills of plans written before version 2, and what they are now. */
  old?: Record<SkillId, SkillId[]>;
  sample: Omit<Plan, 'id' | 'job'>;
}

export interface Step { g: SkillId; o: SkillId[] }
export type HitKind = 'aoe' | 'tank' | 'away';
export interface Hit { t: number; d: number; kind: HitKind; name: string }

export interface Plan {
  id: string;
  job: string;
  name: string;
  gcd: number;
  steps: Step[];
  /** First and last GCD of the part that repeats. */
  loop: [number, number];
  hits: Hit[];
}

/** What the user changed: values over the built-in ones, and skills of their own. */
export type SkillEdit = Partial<Pick<Skill, 'name' | 'cast' | 'recast' | 'cool' | 'lasts' | 'lock'>>;
export interface JobEdits { changed: Record<SkillId, SkillEdit>; own: SkillSet }

export interface RotationFile {
  version: number;
  job: string;
  plans: Plan[];
  /** The plan shown last, per job. */
  current: Record<string, string>;
  view: { zoom: number; cooldowns: boolean; raid: boolean; boss: boolean };
  edits: Record<string, JobEdits>;
}
