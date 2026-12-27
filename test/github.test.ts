import { execFileSync } from 'node:child_process';
import * as real from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { REPO } from '../src/shared/update';

// Windows does not delete read-only files, and Git makes its objects read-only
vi.mock('node:fs', async (load) => {
  const fs = await load<typeof real>();
  const rmSync = (p: string, o?: real.RmOptions) => {
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) for (const f of fs.readdirSync(p, { recursive: true, withFileTypes: true })) if (f.isFile() && !(fs.statSync(join(f.parentPath, f.name)).mode & 0o200)) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
    fs.rmSync(p, o);
  };
  return { ...fs, default: { ...fs, rmSync }, rmSync };
});
const { bring } = await import('../src/main/github');

const root = real.mkdtempSync(join(tmpdir(), 'github-'));
const src = join(root, 'src');
const own = join(root, 'updates');
const git = (...a: string[]) => execFileSync('git', ['-C', src, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'pipe' });
const publish = (text: string) => { real.writeFileSync(join(src, 'DesktopTools-update.zip'), text); git('add', '-A'); git('commit', '-q', '-m', text); };
beforeAll(() => {
  real.mkdirSync(src);
  execFileSync('git', ['init', '-q', '-b', 'updates', src]);
  vi.stubEnv('GIT_CONFIG_COUNT', '1'); vi.stubEnv('GIT_CONFIG_KEY_0', `url.${src}.insteadOf`); vi.stubEnv('GIT_CONFIG_VALUE_0', REPO);
});
afterAll(() => vi.unstubAllEnvs());
const got = () => real.readFileSync(join(own, 'DesktopTools-update.zip'), 'utf8');

it('brings one update after the other and leaves nothing behind', async () => {
  publish('one'); expect(await bring(own, false)).toBe('ok'); expect(got()).toBe('one');
  publish('two'); expect(await bring(own, false)).toBe('ok'); expect(got()).toBe('two');
  expect(real.readdirSync(own).sort()).toEqual(['DesktopTools-update.zip', 'from']);
});
it('gets past what an older version left', async () => {
  const left = join(own, 'fetching', 'objects', '13');
  real.mkdirSync(left, { recursive: true }); real.writeFileSync(join(left, 'x'), '', { mode: 0o444 });
  publish('three'); expect(await bring(own, false)).toBe('ok'); expect(got()).toBe('three');
  expect(real.readdirSync(own).sort()).toEqual(['DesktopTools-update.zip', 'from']);
});
