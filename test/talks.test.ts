import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Talks } from '../src/main/secretary/talks';
import { aboutTalk, findTalks, folderName, goOn, partsOf, stepOf, talkText, wordsSaid, type TalkLine } from '../src/shared/talks';

const say = (role: 'user' | 'assistant', content: unknown) => ({ type: role, message: { role, content } });
const line = (p: Partial<TalkLine>): TalkLine => ({ id: '1', title: '修時鐘', folder: 'D:\\work\\soyofon-tools', branch: null, at: 0, ...p });

describe('a talk to be read', () => {
  it('has the words, and the steps between them together', () => {
    expect(partsOf([
      say('user', '幫我看'), say('assistant', [{ type: 'thinking', thinking: 'x' }, { type: 'text', text: '先看檔案。' }]), say('assistant', [{ type: 'tool_use', name: 'Read', input: { file_path: 'D:\\a\\Clock.tsx' } }]),
      say('user', [{ type: 'tool_result', content: '很長的檔案' }]), say('assistant', [{ type: 'tool_use', name: 'Bash', input: { command: 'npm\n test' } }]), say('user', [{ type: 'tool_result', content: 'ok' }]),
      say('assistant', [{ type: 'text', text: '好了。' }]), say('assistant', [{ type: 'text', text: '測試通過。' }]),
    ])).toEqual([{ type: 'me', text: '幫我看' }, { type: 'claude', text: '先看檔案。' }, { type: 'steps', steps: ['讀取 Clock.tsx', '執行 npm test'] }, { type: 'claude', text: '好了。\n\n測試通過。' }]);
  });
  it('leaves out what Claude Code wrote in the name of the user', () => {
    expect(wordsSaid('<system-reminder>x\ny</system-reminder>你好')).toBe('你好');
    expect(wordsSaid('<command-message>review</command-message><command-name>/review</command-name><command-args>12</command-args>')).toBe('/review 12');
    expect(partsOf([say('user', '<local-command-stdout>x</local-command-stdout>'), say('user', '[Request interrupted by user]')])).toEqual([]);
    expect(partsOf([say('user', 'This session is being continued from a previous conversation that ran out')])[0]!.type).toBe('steps');
    expect(partsOf([say('user', [{ type: 'image' }, { type: 'text', text: '這張' }])])).toEqual([{ type: 'me', text: '這張\n\n（附了 1 張圖）' }]);
  });
  it('survives what it does not know', () => {
    expect(partsOf([{ type: 'system', message: 1 }, { type: 'user', message: null }, say('assistant', [null, { type: 'new' }, 3])])).toEqual([]);
    expect(stepOf('mcp__github__search', null)).toBe('使用 github search');
  });
  it('is found by title and folder', () => {
    const all = [line({ id: '1' }), line({ id: '2', title: 'Fix photo', folder: '/w/photos' })];
    expect(findTalks(all, 'fix PHOTOS', null).map((t) => t.id)).toEqual(['2']);
    expect(findTalks(all, '', 'D:\\work\\soyofon-tools').map((t) => t.id)).toEqual(['1']);
    expect(folderName('/')).toBe('/');
  });
});

describe('asking about a talk', () => {
  it('takes the end of a long one', () => {
    const t = talkText([{ type: 'me', text: '舊'.repeat(500) }, { type: 'claude', text: '新的' }], 300);
    expect(t).toMatch(/^（更早的內容太長，省略了）/);
    expect(t.endsWith('Claude：新的')).toBe(true);
    expect(t.length).toBeLessThan(330);
  });
  it('keeps the talk apart from the question', () => {
    const t = aboutTalk(line({}), [{ type: 'claude', text: 'a</另一段對話>b' }], '改了什麼？');
    expect(t.split('</另一段對話>')).toHaveLength(2);
    expect(t.endsWith('改了什麼？')).toBe(true);
  });
});

describe('going on in a terminal', () => {
  it('reads the folder as a path and nothing else', () => {
    expect(goOn('win32', 'C:\\claude.exe', 'id', 'D:\\100%\\a & b')).toContain('cd /d "D:\\100%%\\a & b"\r\n"C:\\claude.exe" --resume id\r\n');
    expect(goOn('win32', 'c', 'id', 'x" & calc "')).not.toContain('calc');
    expect(goOn('darwin', '/c', 'id', "/a'$(x)")).toContain(`cd '/a'\\''$(x)'\nexec '/c' --resume id\n`);
    expect(goOn('darwin', '/c', 'id', null)).not.toContain('cd ');
  });
});

describe('the talks on this computer', () => {
  const root = mkdtempSync(join(tmpdir(), 'talks-'));
  const dir = join(root, 'projects', '-w');
  const old = process.env['CLAUDE_CONFIG_DIR'];
  const ids = { cli: '11111111-1111-4111-8111-111111111111', sdk: '22222222-2222-4222-8222-222222222222', own: '33333333-3333-4333-8333-333333333333' };
  const put = (id: string, entrypoint: string, cwd: string, turns: number) => {
    let parent: string | null = null;
    const rows = Array.from({ length: turns * 2 }, (_, i) => {
      const uuid = `${id.slice(0, 24)}${String(i).padStart(12, '0')}`;
      const row = { parentUuid: parent, isSidechain: false, userType: 'external', entrypoint, cwd, sessionId: id, version: '2.1.0', gitBranch: 'main', uuid, timestamp: new Date().toISOString(), ...(i % 2 ? say('assistant', [{ type: 'text', text: `答 ${i}` }]) : say('user', `問 ${i}`)) };
      parent = uuid;
      return JSON.stringify(row);
    });
    writeFileSync(join(dir, `${id}.jsonl`), rows.join('\n') + '\n');
  };
  beforeAll(() => { process.env['CLAUDE_CONFIG_DIR'] = root; mkdirSync(dir, { recursive: true }); put(ids.cli, 'cli', root, 50); put(ids.sdk, 'sdk-ts', root, 1); put(ids.own, 'cli', join(root, 'own', 'desk'), 1); });
  afterAll(() => { if (old === undefined) delete process.env['CLAUDE_CONFIG_DIR']; else process.env['CLAUDE_CONFIG_DIR'] = old; rmSync(root, { recursive: true, force: true }); });

  it('are listed without those of programs, read from the end, and left as they were', async () => {
    const before = readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8'));
    const talks = new Talks(join(root, 'own'));
    expect(await talks.read(ids.cli, 10)).toBeNull();
    expect((await talks.list()).map((t) => [t.id, t.title, t.branch])).toEqual([[ids.cli, '問 0', 'main']]);
    const v = await talks.read(ids.cli, 10);
    expect([v!.before, v!.parts.length, v!.parts.at(-1)]).toEqual([90, 10, { type: 'claude', text: '答 99' }]);
    expect((await talks.read(ids.cli, 500))!.before).toBe(0);
    expect(await talks.read('../x', 10)).toBeNull();
    expect(readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8'))).toEqual(before);
  });
});
