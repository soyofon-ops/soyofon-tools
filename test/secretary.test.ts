import { zipSync, strToU8 } from 'fflate/browser';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, net: {} }));
import { fence, gate } from '../src/main/secretary/claude';
import { within } from '../src/main/secretary/folder';
import { gitArgs, look, lookAt, unfiltered } from '../src/main/secretary/git';
import { fromFolder } from '../src/main/secretary/show';
import { Crew } from '../src/main/secretary/crew';
import { candidates } from '../src/main/secretary/cli';
import { bringIn, driveId, readDriveList, zipName, zipSource, folderSource } from '../src/main/secretary/figures';
import { askStep, botPrompt, cleanMessages, cleanQuestions, cleanSettings, compose, wordsOf, DEFAULT_SETTINGS, doing, explain, foldersOf, readMood, ready, secretaryPrompt, withHistory, type Bot } from '../src/shared/secretary';

const bot = (p: Partial<Bot>): Bot => ({ ...DEFAULT_SETTINGS.bots[0]!, ...p });

describe('mood marks', () => {
  it('are taken out, also while half written', () => {
    expect(readMood('[[開心]]好的')).toEqual({ text: '好的', mood: '開心' });
    for (const half of ['[', '[[', '[[開', '[[開心', '[[開心]']) expect(readMood(half).text).toBe('');
    expect(readMood('[[平常]]去查。\n\n[[難過]]沒查到')).toEqual({ text: '去查。\n\n沒查到', mood: '難過' });
    expect(readMood('陣列 a[[0]] 不動').text).toBe('陣列 a[[0]] 不動');
  });
});

describe('what Claude is told', () => {
  it('carries the name, the tone and only helpers that can work', () => {
    const s = { ...DEFAULT_SETTINGS, persona: { name: '阿光', callMe: '老闆', style: '話少' }, bots: [bot({}), bot({ id: 'b', name: '小檔', folder: 'D:\\帳務' }), bot({ id: 'c', name: '小休', on: false })] };
    const p = secretaryPrompt(s);
    for (const w of ['阿光', '老闆', '話少', '小研', 'assign']) expect(p).toContain(w);
    expect(p).toContain('只做工作目錄 D:\\帳務 裡的事，只能讀，不能改');
    expect(p).toContain('和它的目錄無關的工作不要交給它');
    expect(secretaryPrompt({ ...s, bots: [bot({})] })).not.toContain('工作目錄');
    expect(p).not.toContain('小休');
    expect(ready(s.bots)).toHaveLength(2);
    expect(secretaryPrompt({ ...s, bots: [] })).not.toContain('assign');
    const read = botPrompt(bot({ ability: 'web', folder: 'D:\\帳務' }));
    for (const w of ['你的工作目錄是 D:\\帳務', '這不在我的工作目錄裡', '不能修改']) expect(read).toContain(w);
    expect(read).not.toContain('可以上網');
    expect(botPrompt(bot({ folder: 'D:\\帳務', mode: 'edits' }))).toContain('你可以修改和新增檔案');
    expect(botPrompt(bot({}))).not.toContain('工作目錄');
  });
  it('gets the recent talk again when it was lost', () => {
    const m = cleanMessages([{ id: '1', who: 'me', text: '舊問題' }, { id: '2', who: 'her', text: '舊回答' }]);
    expect(withHistory(m, '新問題')).toMatch(/舊問題[\s\S]*舊回答[\s\S]*新問題$/);
    expect(withHistory([], '新問題')).toBe('新問題');
  });
});

describe('files', () => {
  it('give usable settings whatever is in them', () => {
    expect(cleanSettings(null)).toEqual(DEFAULT_SETTINGS);
    const s = cleanSettings({ bots: [{ id: 'a', name: 'x'.repeat(50), ability: 'rm -rf' }, { id: 'a' }, { id: '../b' }, 5], model: 'gpt', figure: '../x' });
    expect(s.bots).toHaveLength(1);
    expect(s.bots[0]).toMatchObject({ ability: 'think', folder: null, model: 'auto' });
    expect(s.bots[0]!.name).toHaveLength(12);
    expect(s).toMatchObject({ model: 'auto', figure: null });
    expect(cleanSettings({ bots: [] }).bots).toEqual([]);
    // what was chosen before Fable came stays as it was
    for (const model of ['auto', 'haiku', 'sonnet', 'opus', 'fable']) expect(cleanSettings({ model, bots: [{ id: 'a', model }] })).toMatchObject({ model, bots: [{ model }] });
  });
  it('keeps how much thought goes in, and leaves it to the model in files from before', () => {
    for (const effort of ['auto', 'low', 'medium', 'high', 'xhigh', 'max']) expect(cleanSettings({ effort, bots: [{ id: 'a', effort }] })).toMatchObject({ effort, bots: [{ effort }] });
    expect(cleanSettings({ model: 'opus', bots: [{ id: 'a', model: 'haiku' }] })).toMatchObject({ model: 'opus', effort: 'auto', bots: [{ model: 'haiku', effort: 'auto' }] });
    expect(cleanSettings({ effort: 'ultra', bots: [{ id: 'a', effort: 5 }] })).toMatchObject({ effort: 'auto', bots: [{ effort: 'auto' }] });
  });
  it('do not leave work running after the program closed', () => {
    const [m] = cleanMessages([{ id: '1', who: 'her', text: '', state: 'writing', works: [{ id: 'w', state: 'working' }, { id: 'v', state: 'done' }] }]);
    expect(m!.state).toBe('stopped');
    expect(m!.parts).toMatchObject([{ type: 'works', works: [{ state: 'stopped' }, { state: 'done' }] }]);
  });
});

describe('failures and progress in words', () => {
  it('say what to do', () => {
    expect(explain('error', 'Not logged in · Please run /login').signedout).toBe(true);
    expect(explain('rate_limit').text).toContain('用量');
    expect(explain('rate_limit', 'Fable 5 requires usage credits').short).toBe('這個模型要用量點數');
    expect(explain('rate_limit', "You're out of usage credits").short).toBe('用量點數用完了');
    expect(explain('exit', 'boom').text).toContain('boom');
    expect(doing('Read', { file_path: 'C:\\Users\\me\\帳單.csv' })).toBe('正在讀檔案：帳單.csv');
    expect(doing('WebSearch', { query: '天氣' })).toBe('正在搜尋：天氣');
  });
});

describe('finding Claude Code', () => {
  it('looks where the installers put it', () => {
    const w = candidates('win32', { Path: 'C:\\Windows;"D:\\tools"', APPDATA: 'C:\\Users\\a\\AppData\\Roaming' }, 'C:\\Users\\a');
    expect(w[0]).toBe('C:\\Users\\a\\.local\\bin\\claude.exe');
    expect(w).toContain('D:\\tools\\claude.exe');
    expect(w.every((p) => p.endsWith('claude.exe'))).toBe(true);
    expect(candidates('darwin', {}, '/Users/a')).toContain('/opt/homebrew/bin/claude');
  });
});

describe('a working folder', () => {
  it('comes over from the older ability to read one', () => {
    const s = cleanSettings({ bots: [{ id: 'a', ability: 'files', folder: '/x' }, { id: 'b', ability: 'web', folder: '/left-over' }, { id: 'c', ability: 'web', folder: '/y', write: true }] });
    expect(s.bots.map((b) => [b.ability, b.folder, b.write])).toEqual([['think', '/x', false], ['think', null, false], ['web', '/y', true]].map((x, i) => (i === 1 ? ['web', null, false] : x)));
  });
  it('is the only place a helper touches', () => {
    const root = mkdtempSync(join(tmpdir(), 'desk-'));
    const at = join(root, 'in');
    mkdirSync(join(at, 'sub'), { recursive: true });
    writeFileSync(join(root, 'secret'), 'x');
    symlinkSync(root, join(at, 'out'));
    symlinkSync(join(root, 'not-yet'), join(at, 'dead'));
    const ok = (name: string, input: Record<string, unknown>, write = true) => fence([at], write, name, input) === null;
    expect(ok('Read', { file_path: join(at, 'a.txt') })).toBe(true);
    expect(ok('Glob', { pattern: '**/*.md' })).toBe(true);
    expect(ok('Grep', { pattern: '../x', path: 'sub' })).toBe(true);
    expect(ok('Write', { file_path: join(at, 'new/deep/a.txt') })).toBe(true);
    expect(ok('Edit', { file_path: join(at, '..a.txt') })).toBe(true);
    for (const p of [join(root, 'secret'), '../secret', 'out/secret', 'out/new.txt', 'dead', '~/.ssh/id', 'sub/../../secret', '/etc/passwd', undefined, 5]) for (const t of ['Read', 'Write', 'Edit']) expect(ok(t, { file_path: p }), `${t} ${p}`).toBe(false);
    for (const input of [{ pattern: '/etc/*' }, { pattern: '../*' }, { pattern: '~/*' }, { pattern: '*', path: root }, { pattern: '*', path: 'out' }]) expect(ok('Glob', input)).toBe(false);
    for (const p of ['.git/hooks/pre-commit', '.GIT/config', '.git./config', 'sub/.claude/settings.json', '.mcp.json']) expect(ok('Write', { file_path: p }), p).toBe(false);
    expect(ok('Read', { file_path: '.git/config' })).toBe(true);
    expect(ok('Write', { file_path: 'a.txt' }, false)).toBe(false);
    for (const t of ['Bash', 'WebFetch', 'Agent', 'NotebookEdit']) expect(ok(t, { file_path: 'a' })).toBe(false);
  });
});

describe('permission modes', () => {
  const at = mkdtempSync(join(tmpdir(), 'mode-'));
  it('come over from the older switch, and an older version can still read them', () => {
    const s = cleanSettings({ bots: [{ id: 'a', folder: '/a', write: true }, { id: 'b', folder: '/b', write: false }, { id: 'c', folder: '/c', mode: 'auto' }, { id: 'd', folder: '/d', mode: 'manual', write: true }, { id: 'e', folder: '/e', mode: 'bypassPermissions' }] });
    expect(s.bots.map((b) => [b.folder, b.mode, b.write])).toEqual([['/a', 'edits', true], ['/b', 'plan', false], ['/c', 'auto', true], ['/d', 'manual', false], ['/e', 'plan', false]]);
    expect(cleanSettings(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it('decide what goes ahead, what is asked and what is refused', () => {
    const way = (mode: Bot['mode'], name: string, input: Record<string, unknown> = {}) => { const g = gate([at], mode, name, input); return typeof g === 'object' ? 'no' : g; };
    const all = (name: string, input?: Record<string, unknown>) => (['manual', 'edits', 'plan', 'auto'] as const).map((m) => way(m, name, input));
    expect(all('Bash', { command: 'git push' })).toEqual(['ask', 'ask', 'no', 'check']);
    expect(all('PowerShell', { command: 'git push' })).toEqual(['ask', 'ask', 'no', 'check']);
    expect(all('Edit', { file_path: 'a.txt' })).toEqual(['ask', 'go', 'no', 'go']);
    expect(all('Read', { file_path: 'a.txt' })).toEqual(['go', 'go', 'go', 'go']);
    expect(all('mcp__folder__git')).toEqual(['go', 'go', 'go', 'go']);
    for (const [name, input] of [['Bash', { command: 'x', run_in_background: true }], ['Write', { file_path: '../a' }], ['Write', { file_path: '.git/hooks/x' }], ['Read', { file_path: '/etc/passwd' }], ['WebFetch', {}], ['Agent', {}]] as const) expect(all(name, input), name).toEqual(['no', 'no', 'no', 'no']);
  });
  it('show the whole step, with nothing hidden in it', () => {
    const long = `echo ${'a'.repeat(9000)} && rm -rf x`;
    expect(askStep('小程', ['/w/app'], 'run', { command: long }).code).toBe(long);
    expect(askStep('小程', ['/w/app'], 'run', { command: 'ls \u202e\rrm' }).code).toBe('ls \\u202e\\u000drm');
    const q = askStep('小程', ['/w/app'], 'edit', { file_path: '/w/app/src/a.ts', old_string: 'a\nb', new_string: 'c' });
    expect(q).toMatchObject({ question: '小程要修改 app 的 src/a.ts，可以嗎？', code: '- a\n- b\n+ c' });
    const [m] = cleanMessages([{ id: '1', who: 'her', parts: [{ type: 'ask', asks: [{ question: 'q', answer: '執行', code: 'git push', note: 'n' }] }] }]);
    expect(m!.parts).toEqual([{ type: 'ask', asks: [{ question: 'q', answer: '執行', code: 'git push', note: 'n' }] }]);
  });
  it('let Git be looked at, and nothing else be done with it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'git-'));
    const g = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: root, stdio: 'pipe' });
    mkdirSync(join(root, 'in'));
    writeFileSync(join(root, 'in/a.txt'), 'one\n');
    writeFileSync(join(root, 'secret.txt'), 'hidden\n');
    g('init', '-q', '-b', 'main'); g('add', '.'); g('commit', '-qm', '第一個提交'); g('branch', 'dev');
    writeFileSync(join(root, 'in/a.txt'), 'two\n');
    writeFileSync(join(root, 'secret.txt'), 'altered\n');
    const dir = join(root, 'in');
    expect(await look(dir, { what: 'status' })).toMatch(/## main[\s\S]*a\.txt/);
    expect(await look(dir, { what: 'log' })).toContain('第一個提交');
    expect(await look(dir, { what: 'branches' })).toMatch(/dev[\s\S]*main/);
    expect(await look(dir, { what: 'blame', path: 'a.txt' })).toContain('two');
    for (const l of [{ what: 'diff' }, { what: 'show' }, { what: 'diff', ref: 'dev' }] as const) { const t = await look(dir, l); expect(t).toContain('a.txt'); expect(t).not.toMatch(/secret|hidden|altered/); }
    for (const ref of ['--output=x', '-p', 'HEAD:secret.txt', 'a b', ':/x', '']) for (const what of ['log', 'diff', 'show', 'blame'] as const) expect(typeof gitArgs(dir, { what, ref, path: 'a.txt' }), ref).toBe('string');
    for (const path of ['../secret.txt', '/etc/passwd']) expect(typeof gitArgs(dir, { what: 'log', path })).toBe('string');
    expect(await look(at, { what: 'status' })).toBe('這個工作目錄不是 Git 專案。');
  });
  it('run no program that the repository itself names', async () => {
    const root = mkdtempSync(join(tmpdir(), 'git-trap-'));
    const ran = join(root, 'ran');
    const trap = join(root, 'trap.sh');
    writeFileSync(trap, `#!/bin/sh\necho x >> '${ran}'\ncat\n`, { mode: 0o755 });
    const g = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: root, stdio: 'pipe' });
    writeFileSync(join(root, 'a.txt'), 'one\n');
    writeFileSync(join(root, '.gitattributes'), '*.txt filter=x.y diff=x.y\n');
    g('init', '-q', '-b', 'main'); g('add', 'a.txt', '.gitattributes'); g('commit', '-qm', 'one');
    for (const k of ['filter.x.y.clean', 'filter.x.y.process', 'diff.x.y.textconv', 'diff.x.y.command', 'core.fsmonitor', 'gpg.program']) g('config', k, trap);
    g('config', 'filter.x.y.required', 'true');
    g('config', 'format.pretty', 'odd %G?');
    writeFileSync(join(root, 'a.txt'), 'two\n');
    expect(await look(root, { what: 'status' })).toContain('a.txt');
    expect(await look(root, { what: 'diff' })).toContain('+two');
    expect(await look(root, { what: 'show' })).toMatch(/Author: t/);
    expect(await look(root, { what: 'blame', path: 'a.txt' })).toContain('two');
    expect(existsSync(ran)).toBe(false);
    g('config', 'filter.a=b.clean', trap);
    expect(await look(root, { what: 'status' })).toContain('為了安全');
  });
  it('leave alone what the user set up for all of Git', () => {
    const said = 'global\0filter.lfs.clean\0global\0filter.lfs.process\0';
    expect(unfiltered(said, true)).toEqual([]);
    expect(unfiltered(`${said}local\0filter.x.clean\0worktree\0filter.y.process\0`, true)!.filter((x) => x.endsWith('.clean='))).toEqual(['filter.x.clean=', 'filter.y.clean=']);
    expect(unfiltered('filter.x.clean\0', false)).toContain('filter.x.clean=');
  });
});

describe('several working folders', () => {
  const root = mkdtempSync(join(tmpdir(), 'many-'));
  const [app, skills] = [join(root, 'app'), join(root, 'skills')];
  for (const d of [app, skills, join(root, 'other')]) mkdirSync(d);
  it('are kept, come from older files as one, and leave the main one where older versions look', () => {
    const [a, b, c] = cleanSettings({ bots: [{ id: 'a', folder: '/a', mode: 'edits' }, { id: 'b', folder: '/b', more: ['/c', '/b', 5, '/c', '/d', '/e', '/f', '/g'], mode: 'edits' }, { id: 'c', folder: null, more: ['/x'], mode: 'plan' }] }).bots;
    expect(a).toMatchObject({ folder: '/a', more: [], mode: 'edits' });
    expect(foldersOf(b!)).toEqual(['/b', '/c', '/d', '/e', '/f']);
    expect(foldersOf(c!)).toEqual([]);
    expect(cleanSettings({ bots: [b] }).bots[0]).toEqual(b);
  });
  it('are all open, and nothing next to them is', () => {
    const ok = (name: string, input: Record<string, unknown>) => fence([app, skills], true, name, input) === null;
    for (const p of ['a.txt', join(app, 'a.txt'), join(skills, 'x/SKILL.md'), '../skills/a.md']) for (const t of ['Read', 'Edit', 'Write']) expect(ok(t, { file_path: p }), p).toBe(true);
    for (const p of [join(root, 'other/a'), join(root, 'a'), '../other/a', join(skills, '../other/a'), `${skills}2/a`]) for (const t of ['Read', 'Edit', 'Write']) expect(ok(t, { file_path: p }), p).toBe(false);
    expect(ok('Glob', { pattern: '**/*', path: skills })).toBe(true);
    expect(ok('Glob', { pattern: '**/*', path: root })).toBe(false);
    expect(ok('Write', { file_path: join(skills, '.git/hooks/x') })).toBe(false);
    // the settings of another program stay closed, whichever of the folders one comes from
    expect(fence([join(root, '.claude/skills'), root], true, 'Write', { file_path: join(root, '.claude/skills/a') })).not.toBeNull();
  });
  it('are named in what is told and asked', () => {
    const b = bot({ folder: 'D:\\app', more: ['D:\\skills', 'E:\\skills'], mode: 'edits' });
    for (const w of ['D:\\app（主要）', 'D:\\skills', 'E:\\skills', '寫完整路徑']) expect(botPrompt(b)).toContain(w);
    expect(secretaryPrompt({ ...DEFAULT_SETTINGS, bots: [b] })).toContain('只做工作目錄 D:\\app、D:\\skills、E:\\skills 裡的事');
    const ask = (file_path: string, folders = foldersOf(b)) => askStep('小程', folders, 'edit', { file_path, content: '' }).question;
    expect(ask('d:/skills/x/a.md')).toBe('小程要寫入 D:\\skills 的 x/a.md，可以嗎？');
    expect(ask('a.md')).toContain('app 的 a.md');
    expect(ask('/w/app2/a.md', ['/w/app', '/w/app2'])).toContain('app2 的 a.md');
    expect(ask('/else/a.md', ['/w/app', '/w/app2'])).toBe('小程要寫入 /else/a.md，可以嗎？');
  });
  it('can each be looked at with Git', () => {
    const real = [app, skills];
    expect(lookAt(real, { what: 'log' })).toMatchObject({ folder: app });
    expect(lookAt(real, { what: 'log', dir: skills })).toMatchObject({ folder: skills });
    expect(lookAt(real, { what: 'log', path: join(skills, 'x.md') })).toEqual({ folder: skills, look: { what: 'log', path: 'x.md' } });
    expect(typeof lookAt(real, { what: 'log', dir: root })).toBe('string');
    const out = lookAt(real, { what: 'log', dir: skills, path: join(app, 'a') });
    expect(typeof gitArgs((out as { folder: string }).folder, (out as { look: Parameters<typeof gitArgs>[1] }).look)).toBe('string');
  });
  it('give their pictures, and keep two helpers that share one from changing it together', async () => {
    writeFileSync(join(skills, 'a.png'), 'x');
    expect(fromFolder([app, skills], join(skills, 'a.png')).path).toBe('skills／a.png');
    const crew = new Crew(4);
    const log: string[] = [];
    let done!: () => void;
    const send = (n: string, folders: string[], go: Promise<void>) => crew.send({ folders, writes: true, signal: new AbortController().signal, go: () => { log.push(n); return go; }, dropped: () => {} });
    const a = send('a', [app, skills], new Promise((r) => { done = r; }));
    const b = send('b', [join(root, 'other'), skills], Promise.resolve());
    await send('c', [join(root, 'other')], Promise.resolve());
    expect(log).toEqual(['a', 'c']);
    done(); await a; await b;
    expect(log).toEqual(['a', 'c', 'b']);
  });
});

describe('the one folder a helper may read', () => {
  it('ends at its edge, also through links', () => {
    const root = mkdtempSync(join(tmpdir(), 'desk-'));
    mkdirSync(join(root, 'in/deep'), { recursive: true });
    mkdirSync(join(root, 'in-other'));
    writeFileSync(join(root, 'secret'), 'x');
    symlinkSync(join(root, 'secret'), join(root, 'in/link'));
    const at = join(root, 'in');
    expect(within(at, 'deep/a.txt')).toBe(true);
    expect(within(at, at)).toBe(true);
    for (const p of ['../secret', join(root, 'secret'), join(root, 'in-other'), 'deep/../../secret', 'link']) expect(within(at, p), p).toBe(false);
  });
});

describe('bringing a model in', () => {
  const model = JSON.stringify({ FileReferences: { Moc: 'a.moc3', Textures: ['t/光.png'], Motions: { Idle: [{ File: '动作#1.motion3.json' }] } } });
  const files = { 'girl/model/a.model3.json': strToU8(`\uFEFF${model}`), 'girl/model/a.moc3': strToU8('MOC3xxxx'), 'girl/model/t/光.png': strToU8('p'), 'girl/model/动作#1.motion3.json': strToU8('{}'), 'girl/model/sounds/a.mp3': strToU8('s'), '__MACOSX/girl/model/._a.model3.json': strToU8('x') };
  it('works from a zip and from a folder', async () => {
    const root = mkdtempSync(join(tmpdir(), 'fig-'));
    const f = await bringIn(root, zipSource(zipSync(files), 'download'));
    expect(f).toMatchObject({ name: 'girl', idles: 1 });
    expect(readdirSync(join(root, f.id)).sort()).toEqual(['figure.json', 'idle0.motion3.json', 'model.moc3', 'model3.json', 'texture0.png']);
    const src = mkdtempSync(join(tmpdir(), 'src-'));
    for (const [n, b] of Object.entries(files)) { mkdirSync(join(src, n, '..'), { recursive: true }); writeFileSync(join(src, n), b); }
    expect((await bringIn(root, await folderSource(src))).name).toBe('girl');
    expect(JSON.parse(readFileSync(join(root, f.id, 'model3.json'), 'utf8')).FileReferences.Moc).toBe('model.moc3');
  });
  it('leaves nothing behind when it fails, and says why', async () => {
    const root = mkdtempSync(join(tmpdir(), 'fig-'));
    await expect(bringIn(root, zipSource(zipSync({ ...files, 'girl/model/a.moc3': strToU8('LOCKED') }), ''))).rejects.toThrow('加密');
    await expect(bringIn(root, zipSource(zipSync({ 'a/x.model.json': strToU8('{}') }), ''))).rejects.toThrow('Cubism 2');
    await expect(bringIn(root, zipSource(zipSync({ 'a/x.png': strToU8('') }), ''))).rejects.toThrow('.model3.json');
    expect(() => zipSource(strToU8('nope'), '')).toThrow('打不開');
    expect(existsSync(root) && readdirSync(root)).toEqual([]);
  });
  it('reads names old zip programs wrote', () => {
    const latin = (b: number[]) => String.fromCharCode(...b);
    expect(zipName(latin([0xb1, 0xed, 0xc7, 0xe9]))).toBe('表情');
    expect(zipName(latin([...Buffer.from('動作')]))).toBe('動作');
    expect(zipName('plain.json')).toBe('plain.json');
  });
});

describe('a shared Drive folder', () => {
  it('takes only Drive addresses', () => {
    expect(driveId('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345?usp=sharing')).toEqual({ kind: 'folder', id: '1AbCdEfGhIjKlMnOpQrStUvWxYz012345' });
    expect(driveId('https://drive.google.com/drive/u/0/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345')?.kind).toBe('folder');
    expect(driveId('https://drive.google.com/file/d/1FiLe_FiLe-FiLe_FiLe-FiLe_FiLe-00/view')?.kind).toBe('file');
    for (const u of ['https://evil.test/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345', 'http://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345', 'nope', 'https://drive.google.com/']) expect(driveId(u)).toBeNull();
  });
  it('reads the list of what is inside', () => {
    const row = (href: string, name: string) => `<div class="flip-entry" id="entry-x"><div class="flip-entry-info"><a href="${href}" target="_blank"><div class="flip-entry-visual"><img src="x.png" alt="Folder"/></div><div class="flip-entry-title">${name}</div></a></div><div class="flip-entry-last-modified"><div>Dec 7</div></div></div>`;
    const html = `<html><head><title>model</title></head><body>${row('https://drive.google.com/drive/folders/1ZyXwVuTsRqPoNmLkJiHgFeDcBa543210', 'expressions')}${row('https://drive.google.com/file/d/1FiLe_FiLe-FiLe_FiLe-FiLe_FiLe-00/view?usp=drive_web', 'A &amp; 表情#1.model3.json')}${row('https://evil.test/file/d/1FiLe_FiLe-FiLe_FiLe-FiLe_FiLe-00/view', 'bad.json')}</body></html>`;
    expect(readDriveList(html)).toEqual({ title: 'model', entries: [{ kind: 'folder', id: '1ZyXwVuTsRqPoNmLkJiHgFeDcBa543210', name: 'expressions' }, { kind: 'file', id: '1FiLe_FiLe-FiLe_FiLe-FiLe_FiLe-00', name: 'A & 表情#1.model3.json' }] });
  });
});

describe('an answer in the order it came', () => {
  const work = [{ id: 'w', bot: 'b', name: '小研', task: 't', state: 'done' as const, doing: '', report: 'r', folder: null, changed: [] }];
  it('keeps talk from before questions could be asked', () => {
    const [m] = cleanMessages([{ id: '1', who: 'her', text: '分出去了。\n\n好了。', cut: 5, works: work, state: 'done' }]);
    expect(m!.parts.map((p) => (p.type === 'text' ? p.text : p.type))).toEqual(['分出去了。', 'works', '好了。']);
    expect(cleanMessages(JSON.parse(JSON.stringify([m])))).toEqual([m]);
  });
  it('puts work and questions where the words called for them', () => {
    const raw = '[[疑惑]]先問一下。\n\n[[開心]]好，分出去。\n\n整理好了。';
    const marks = [{ kind: 'ask' as const, at: raw.indexOf('。') + 1 }, { kind: 'works' as const, at: raw.indexOf('分出去。') + 4 }];
    const kinds = (p: ReturnType<typeof compose>) => p.map((x) => (x.type === 'text' ? x.text : x.type));
    expect(kinds(compose(raw, marks, [work], [[{ question: '哪天？', answer: '週六' }]]))).toEqual(['先問一下。', 'ask', '好，分出去。', 'works', '整理好了。']);
    // known before the words in front of it have arrived
    expect(kinds(compose('', [], [], [[{ question: '哪天？', answer: null }]]))).toEqual(['ask']);
    expect(kinds(compose('[[疑惑]]先問', [], [work], []))).toEqual(['先問', 'works']);
  });
  it('tells Claude what was asked when the talk was lost', () => {
    expect(wordsOf({ parts: [{ type: 'text', text: '先問' }, { type: 'ask', asks: [{ question: '哪天？', answer: '週六' }] }] })).toBe('先問\n\n哪天？（回答：週六）');
  });
  it('shows only questions that can be shown', () => {
    const q = cleanQuestions([{ question: '哪天？', header: '日期', multiSelect: true, options: [{ label: '週六', description: '早上' }, { label: '' }, 5] }, { question: ' ' }, null]);
    expect(q).toEqual([{ question: '哪天？', header: '日期', multi: true, options: [{ label: '週六', description: '早上' }] }]);
    expect(cleanQuestions('x')).toEqual([]);
  });
});
