/** What the starter (src/main/boot.ts) offers. It is only renewed with the whole program, so an update names the one it needs. */
export const SHELL = 1;
/** Updates are signed with a key that is not part of the program. */
export const KEY = 'MCowBQYDK2VwAyEAPK8vIKmGBgf7kA+ts/kAQLphylkGw2zOM9jvplE/I+0=';
export const MANIFEST = 'desktop-tools.json';
export const SIGNATURE = 'signature';
/** Where updates are published: one file on a branch of its own. The name in front makes Git take that account. */
export const REPO = 'https://soyofon-ops@github.com/soyofon-ops/soyofon-tools.git';
export const BRANCH = 'updates';
export const PACK_NAME = 'DesktopTools-update.zip';

/** How the last look at GitHub went, and when that was. */
export interface Online { state: 'unknown' | 'ok' | 'signin' | 'offline' | 'nogit' | /** Something on this computer, not GitHub. */ 'disk' | 'failed'; at: number | null }

export interface Manifest {
  app: 'desktop-tools'; version: string; shell: number;
  /** Major version of Electron it was built for. */
  electron: number;
  notes: string[];
  /** Every file in it with its SHA-256. */
  files: Record<string, string>;
}
export interface UpdateView {
  /** A newer version that lies ready. `whole`: this one cannot be swapped in, the whole program has to be replaced. */
  found: { version: string; notes: string[]; whole: boolean } | null;
  busy: 'looking' | 'installing' | null;
  online: Online;
  problem: string | null;
  /** This start is the first one after an update. */
  fresh: boolean;
}

const VERSION = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
export const isVersion = (v: unknown): v is string => typeof v === 'string' && VERSION.test(v);
/** Above 0 when a is newer than b. */
export function compare(a: string, b: string): number {
  const [x, y] = [VERSION.exec(a), VERSION.exec(b)];
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  for (const i of [1, 2, 3]) { const d = Number(x[i]) - Number(y[i]); if (d) return d; }
  return 0;
}

/** Browsers add a number when the name is taken: "DesktopTools-update (1).zip". */
export const isUpdateName = (name: string): boolean => /^DesktopTools-update[^\\/]*\.zip$/i.test(name);

/** The only places an update may put a file. */
export const isUpdateFile = (p: string): boolean => /^(package\.json|(out|resources)\/[A-Za-z0-9@._/-]+)$/.test(p) && !p.split('/').some((x) => !x || x === '.' || x === '..');

export function readManifest(text: string): Manifest | null {
  try {
    const m = JSON.parse(text) as Manifest;
    const files = m?.files;
    if (m?.app !== 'desktop-tools' || !isVersion(m.version) || !Number.isInteger(m.shell) || !Number.isInteger(m.electron) || !files || typeof files !== 'object') return null;
    if (!Object.entries(files).every(([p, h]) => isUpdateFile(p) && /^[0-9a-f]{64}$/.test(h)) || !files['package.json'] || !files['out/main/index.js']) return null;
    return { ...m, notes: (Array.isArray(m.notes) ? m.notes : []).filter((x) => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 200)) };
  } catch { return null; }
}

/** What the starter remembers between two starts. */
export interface Starts { trying: { version: string; times: number } | null; bad: string[] }
export function readStarts(v: unknown): Starts {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<Starts>;
  const t = s.trying;
  return { trying: t && isVersion(t.version) && typeof t.times === 'number' ? { version: t.version, times: t.times } : null, bad: Array.isArray(s.bad) ? s.bad.filter(isVersion) : [] };
}
/** Which version to start: the newest that works, or null for the one the program came with. */
/**
 * A version is made for one Electron, but some do equally well: 44 is there for Macs on which 45 cannot draw, and nothing
 * here needs what is new in 45.
 */
const ALIKE = [44, 45];
export const runsOn = (made: number, here: number): boolean => made === here || (ALIKE.includes(made) && ALIKE.includes(here));

export function choose(own: string, there: { version: string; shell: number; electron: number }[], starts: Starts, shell: number, electron: number): { version: string | null; starts: Starts } {
  const { trying } = starts;
  // twice begun and never up: not a third time
  const bad = trying && trying.times >= 2 && !starts.bad.includes(trying.version) ? [...starts.bad, trying.version] : starts.bad;
  const best = there.filter((v) => compare(v.version, own) > 0 && v.shell <= shell && runsOn(v.electron, electron) && !bad.includes(v.version)).sort((a, b) => compare(b.version, a.version))[0];
  return { version: best?.version ?? null, starts: { bad, trying: best ? { version: best.version, times: trying?.version === best.version ? trying.times + 1 : 1 } : null } };
}
