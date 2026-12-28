import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { choose, compare, isUpdateFile, isUpdateName, readManifest, readStarts } from '../src/shared/update';

vi.mock('electron', () => ({}));
const { peek, place, unpack } = await import('../src/main/update');
const { gitPlaces, reason } = await import('../src/main/github');

const v = (version: string, shell = 1, electron = 45) => ({ version, shell, electron });
const none = readStarts(null);

describe('which version starts', () => {
  it('is the newest that fits', () => {
    expect(choose('0.10.0', [], none, 1, 45).version).toBe(null);
    expect(choose('0.10.0', [v('0.9.9'), v('0.10.2'), v('0.10.10')], none, 1, 45).version).toBe('0.10.10');
    expect(choose('0.10.0', [v('0.11.0', 2), v('0.12.0', 1, 46), v('0.10.1')], none, 1, 45).version).toBe('0.10.1');
    // the whole program was replaced by a newer one
    expect(choose('0.11.0', [v('0.10.5')], none, 1, 45).version).toBe(null);
    // a Mac that needs Electron 44 takes the same updates, but nothing for a later one
    expect(choose('0.10.0', [v('0.11.0', 1, 45), v('0.12.0', 1, 46)], none, 1, 44).version).toBe('0.11.0');
    expect(choose('0.10.0', [v('0.11.0', 1, 45)], none, 1, 43).version).toBe(null);
  });
  it('is not one that did not come up twice', () => {
    const all = [v('0.10.1'), v('0.10.2')];
    let r = choose('0.10.0', all, none, 1, 45);
    expect([r.version, r.starts.trying?.times]).toEqual(['0.10.2', 1]);
    r = choose('0.10.0', all, r.starts, 1, 45);
    expect([r.version, r.starts.trying?.times]).toEqual(['0.10.2', 2]);
    r = choose('0.10.0', all, r.starts, 1, 45);
    expect([r.version, r.starts.bad]).toEqual(['0.10.1', ['0.10.2']]);
    // one start that worked clears the count
    expect(choose('0.10.0', all, { trying: null, bad: [] }, 1, 45).starts.trying?.times).toBe(1);
  });
  it('compares by number', () => {
    expect(['0.10.0', '0.9.1', '1.0.0', '0.10.1'].sort(compare)).toEqual(['0.9.1', '0.10.0', '0.10.1', '1.0.0']);
  });
});

describe('an update file', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const files = { 'package.json': strToU8('{}'), 'out/main/index.js': strToU8('1') };
  const manifest = (more = {}, of: Record<string, Uint8Array> = files) => strToU8(JSON.stringify({ app: 'desktop-tools', version: '0.10.1', shell: 1, electron: 45, notes: ['a'], files: Object.fromEntries(Object.entries(of).map(([p, d]) => [p, createHash('sha256').update(d).digest('hex')])), ...more }));
  const zip = (m: Uint8Array, signed = true, of: Record<string, Uint8Array> = files) => zipSync({ 'desktop-tools.json': m, ...of, ...(signed ? { signature: strToU8(sign(null, m, privateKey).toString('base64')) } : {}) });
  it('is known by its signature', () => {
    expect(peek(zip(manifest()), publicKey)).toMatchObject({ signed: true, manifest: { version: '0.10.1' } });
    expect(peek(zip(manifest(), false), publicKey)?.signed).toBe(false);
    // signed by somebody else
    expect(peek(zip(manifest()))?.signed).toBe(false);
    expect(peek(zipSync({ 'a.txt': strToU8('x') }), publicKey)).toBe(null);
    expect(peek(strToU8('no zip'), publicKey)).toBe(null);
  });
  it('is only taken whole and unchanged, and put in one piece', () => {
    const m = peek(zip(manifest()), publicKey)!.manifest;
    expect(() => unpack(zip(manifest(), true, { ...files, 'out/main/index.js': strToU8('2') }), m)).toThrow();
    expect(() => unpack(zip(manifest(), true, { 'package.json': files['package.json'] }), m)).toThrow();
    const got = unpack(zip(manifest(), true, { ...files, 'out/extra.js': strToU8('x') }), m);
    expect(Object.keys(got).sort()).toEqual(['out/main/index.js', 'package.json']);
    const root = mkdtempSync(join(tmpdir(), 'up-'));
    place(root, m, got);
    place(root, m, got);
    expect(readFileSync(join(root, '0.10.1/out/main/index.js'), 'utf8')).toBe('1');
    expect(existsSync(join(root, '0.10.1.new'))).toBe(false);
  });
  it('cannot name a place outside', () => {
    for (const p of ['../x', 'out/../../x', '/out/x', 'C:/x', 'out\\..\\x', 'node_modules/koffi/index.js', 'out//x', 'starts.json']) expect(isUpdateFile(p), p).toBe(false);
    expect(readManifest(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(manifest())), files: { 'package.json': 'a'.repeat(64), 'out/main/index.js': 'a'.repeat(64), '../x': 'a'.repeat(64) } }))).toBe(null);
    expect(readManifest(new TextDecoder().decode(manifest({ version: '../../x' })))).toBe(null);
    expect(['DesktopTools-update.zip', 'DesktopTools-update (2).zip', 'DesktopTools-windows.zip', 'x.zip'].map(isUpdateName)).toEqual([true, true, false, false]);
  });
});

describe('GitHub', () => {
  it('says why it did not work', () => {
    expect(reason("fatal: could not read Password for 'https://x@github.com': terminal prompts disabled")).toBe('signin');
    expect(reason("remote: Repository not found.\nfatal: repository 'https://github.com/a/b.git/' not found")).toBe('signin');
    expect(reason("fatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 403")).toBe('signin');
    expect(reason("fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com")).toBe('offline');
    expect(reason('fatal: something else')).toBe('failed');
  });
  it('is reached with the Git that is installed', () => {
    const w = gitPlaces('win32', { Path: 'C:\\Windows;"D:\\Git\\cmd"', ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local' });
    expect(w).toEqual(['C:\\Windows\\git.exe', 'D:\\Git\\cmd\\git.exe', 'C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\Users\\a\\AppData\\Local\\Programs\\Git\\cmd\\git.exe']);
    // the one macOS carries only offers to install Git, while there is none
    expect(gitPlaces('darwin', { PATH: '/usr/bin:/bin' }, () => false)).toEqual(['/bin/git', '/opt/homebrew/bin/git', '/usr/local/bin/git']);
    expect(gitPlaces('darwin', { PATH: '/usr/bin' }, () => true)[0]).toBe('/usr/bin/git');
  });
});
