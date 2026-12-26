import { zipSync, strToU8 } from 'fflate/browser';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, net: {} }));
import { fence, within } from '../src/main/secretary/claude';
import { candidates } from '../src/main/secretary/cli';
import { bringIn, driveId, readDriveList, zipName, zipSource, folderSource } from '../src/main/secretary/figures';
import { botPrompt, cleanMessages, cleanQuestions, cleanSettings, compose, wordsOf, DEFAULT_SETTINGS, doing, explain, readMood, ready, secretaryPrompt, withHistory, type Bot } from '../src/shared/secretary';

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
    expect(botPrompt(bot({ folder: 'D:\\帳務', write: true }))).toContain('你可以修改和新增檔案');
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
    const ok = (name: string, input: Record<string, unknown>, write = true) => fence(at, write, name, input) === null;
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
