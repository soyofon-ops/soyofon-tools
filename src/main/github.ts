import { execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { BRANCH, PACK_NAME, REPO, type Online } from '../shared/update';

/*
 * Updates lie on a branch of a private repository. Git and its own credential manager fetch them, so this program
 * never sees a password or token: it only uses what the user signed in to with Git on this computer.
 */
interface Said { code: number; out: Buffer; err: string }

export function gitPlaces(platform: NodeJS.Platform, env: NodeJS.ProcessEnv, has: (p: string) => boolean = existsSync): string[] {
  const exe = platform === 'win32' ? 'git.exe' : 'git';
  const sep = platform === 'win32' ? ';' : delimiter;
  const slash = platform === 'win32' ? '\\' : '/';
  const path = (env['Path'] ?? env['PATH'] ?? '').split(sep).map((p) => p.replace(/^"|"$/g, '')).filter(Boolean);
  const usual = platform === 'win32' ? [env['ProgramFiles'], env['LOCALAPPDATA'] && `${env['LOCALAPPDATA']}\\Programs`].filter(Boolean).map((p) => `${p}\\Git\\cmd`) : ['/usr/bin', '/opt/homebrew/bin', '/usr/local/bin'];
  // /usr/bin/git on a Mac only asks to install the real one while that is missing
  const real = platform !== 'darwin' || ['/Library/Developer/CommandLineTools/usr/bin/git', '/Applications/Xcode.app/Contents/Developer/usr/bin/git'].some(has);
  return [...path, ...usual].filter((p) => real || p.replace(/\/+$/, '') !== '/usr/bin').map((p) => `${p.replace(/[\\/]+$/, '')}${slash}${exe}`);
}

export function git(exe: string, args: string[], ask: boolean, minutes: number, at: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): Promise<Said> {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: ask ? 'always' : 'never', LC_ALL: 'C', ...at.env };
  for (const k of Object.keys(env)) if (/^(GIT_(DIR|WORK_TREE|INDEX_FILE|ASKPASS)|SSH_ASKPASS)$/.test(k)) delete env[k];
  return new Promise((ok) => {
    execFile(exe, args, { env, cwd: at.cwd, windowsHide: true, encoding: 'buffer', maxBuffer: 400 * 1024 * 1024, timeout: minutes * 60_000 }, (e, out, err) => {
      ok({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, out, err: `${err.toString('utf8')}${e?.killed ? '\ntimed out' : ''}` });
    });
  });
}

/** What went wrong, from what Git said. A private repository looks missing to whoever may not see it. */
export function reason(err: string): Online['state'] {
  if (/authentication failed|could not read (username|password)|terminal prompts disabled|interactiv|repository .*not found|\b40[134]\b|permission denied|access denied/i.test(err)) return 'signin';
  if (/could not resolve|unable to access|failed to connect|timed out|connection (was )?(reset|refused|closed)|network/i.test(err)) return 'offline';
  return 'failed';
}

/** Git writes its files read-only, and Windows does not delete those. What cannot go now stays, and is never in the way. */
export function discard(folder: string): void {
  try {
    for (const f of readdirSync(folder, { recursive: true, withFileTypes: true })) if (f.isFile()) try { chmodSync(join(f.parentPath, f.name), 0o666); } catch { /* it may still go */ }
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  } catch (e) { console.error(e); }
}

/** Brings the newest update into `folder`, if it is not there already. Only `ask` may open a window to sign in. */
export async function bring(folder: string, ask: boolean): Promise<Online['state']> {
  const exe = gitPlaces(process.platform, process.env).find((p) => existsSync(p));
  if (!exe) return 'nogit';
  const ref = `refs/heads/${BRANCH}`;
  const look = await git(exe, ['ls-remote', REPO, ref], ask, ask ? 10 : 1);
  if (look.code) { console.error('git', look.err); return reason(look.err); }
  const newest = /^([0-9a-f]{40,64})\t/.exec(look.out.toString('utf8'))?.[1];
  if (!newest) return 'ok';
  const pack = join(folder, PACK_NAME);
  const mark = join(folder, 'from');
  try { if (existsSync(pack) && readFileSync(mark, 'utf8') === newest) return 'ok'; } catch { /* fetched for the first time */ }
  mkdirSync(folder, { recursive: true });
  for (const old of readdirSync(folder)) if (old.startsWith('fetching')) discard(join(folder, old));
  // a new one each time, so that a leftover cannot block it
  const room = mkdtempSync(join(folder, 'fetching-'));
  try {
    const start = await git(exe, ['init', '--quiet', '--bare', room], false, 1);
    const got = start.code ? start : await git(exe, ['-C', room, 'fetch', '--quiet', '--depth', '1', '--no-tags', REPO, `+${ref}:${ref}`], false, 20);
    const file = got.code ? got : await git(exe, ['-C', room, 'cat-file', 'blob', `${ref}:${PACK_NAME}`], false, 2);
    if (file.code) { console.error('git', file.err); return reason(file.err); }
    writeFileSync(`${pack}.part`, file.out);
    renameSync(`${pack}.part`, pack);
    writeFileSync(mark, newest);
    return 'ok';
  } finally { discard(room); }
}
