/** `savage` 零式, `ultimate` 絕境戰, `extreme` 極. */
export type LevelKind = 'savage' | 'ultimate' | 'extreme' | 'other';
export interface Level {
  id: string;
  name: string;
  kind: LevelKind;
  /** Boss names of logs that were put here before, so the next one finds its place. */
  bosses: string[];
}

/** One of the eight places. Without a job nobody stands there. `hp` is the full health, 0 when it is not known. */
export interface Member { job: string | null; hp: number }

export type HitKind = 'aoe' | 'tank';
export interface Hit {
  id: string;
  t: number;
  name: string;
  kind: HitKind;
  /** What the card says. Null until somebody fills it in. */
  damage: number | null;
  /** What each of the eight places lost, null for those it did not hit. */
  taken: (number | null)[];
}

/** `to` is the place of the one it was given to, only for skills that protect one chosen person. Without it nobody was chosen, as in every file from before 0.31. */
export interface Use { id: string; who: number; skill: string; t: number; to?: number }

export interface Timeline {
  id: string;
  level: string;
  name: string;
  from: 'log' | 'hand' | 'copy';
  /** Name of what it was copied from. */
  source: string;
  changed: number;
  length: number;
  team: Member[];
  hits: Hit[];
  uses: Use[];
}

export interface MitigationFile {
  version: number;
  levels: Level[];
  timelines: Timeline[];
  /** The one that was open last. */
  last: string | null;
  /** Pixels per second. */
  zoom: number;
}

/** One fight of a report, as it can be chosen. */
export interface Fight { id: number; boss: string; savage: boolean; kill: boolean; left: number | null; length: number; at: number }
export interface Report { code: string; title: string; fights: Fight[]; /** The one the address points at. */ wanted: number | null }

/** A fight as it was read. The names are only shown while choosing, and never saved. */
export interface Pulled {
  length: number;
  people: { name: string; job: string; hp: number; uses: { skill: string; t: number; /** Follows the order of `people`. */ to?: number }[] }[];
  /** `taken` follows the order of `people`. */
  hits: Omit<Hit, 'id'>[];
}
export type Answer<T> = { ok: true; value: T } | { ok: false; error: string; /** The key does not work, so it has to be entered again. */ key?: boolean };
