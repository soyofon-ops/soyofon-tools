import { existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Handed, Job, Outcome } from '../src/main/secretary/claude';
import { fromFolder, fromWeb, open, type Got, type ShowWish } from '../src/main/secretary/show';
import { cleanShown, measure, nameFor, pictureOf } from '../src/shared/pictures';
import { botPrompt, cleanMessages, compose, secretaryPrompt, wordsOf, DEFAULT_SETTINGS, type Bot, type Chat, type Cue } from '../src/shared/secretary';
import { Speaker } from '../src/shared/speaker';
import { bytes, SAMPLES } from './samples';

const h = vi.hoisted(() => ({ root: '', run: null as unknown as (j: unknown) => Promise<unknown> }));
vi.mock('electron', () => ({ app: { getPath: () => h.root }, net: { isOnline: () => true }, powerMonitor: { on: () => {} }, powerSaveBlocker: { start: () => 1, stop: () => {} }, dialog: {}, shell: {} }));
vi.mock('../src/main/secretary/claude', () => ({ deskServer: (_: unknown, does: unknown) => does, forget: async () => {}, run: (j: unknown) => h.run(j) }));
vi.mock('../src/main/secretary/cli', () => ({ findClaude: async () => '/claude', account: async () => ({ state: 'ready', account: 'x' }) }));

const signal = new AbortController().signal;
const shown = { file: `${'a1'.repeat(16)}.webp`, width: 40, height: 24, what: '燈塔', web: 'https://a.example/p' };

describe('what can be shown', () => {
  it('is told from the bytes, with its size', () => {
    for (const k of ['png', 'jpg', 'gif', 'webp', 'lossless', 'clear'] as const) expect(measure(bytes(k)), k).toMatchObject({ width: 40, height: 24 });
    expect(measure(bytes('upright'))).toEqual({ kind: 'jpg', width: 24, height: 40 });
  });
  it('is nothing else, and nothing that was cut off', () => {
    expect(measure(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    for (const k of Object.keys(SAMPLES) as (keyof typeof SAMPLES)[]) for (let n = 0; n < 40; n++) expect(() => measure(bytes(k).slice(0, n))).not.toThrow();
    const huge = bytes('png');
    huge.set([0, 0, 0x70, 0, 0, 0, 0x70, 0], 16);
    expect(measure(huge)).toBeNull();
  });
  it('is found on a page', () => {
    expect(pictureOf('<meta charset=utf-8><meta content="/a.jpg?x=1&amp;y=2" property="og:image">', 'https://a.example/b/')).toBe('https://a.example/a.jpg?x=1&y=2');
    expect(pictureOf('<meta property="og:image:width" content="300"><meta name=\'twitter:image\' content=\'https://b.example/c.png\'>', 'https://a.example')).toBe('https://b.example/c.png');
    expect(pictureOf('<p>no</p>', 'https://a.example')).toBeNull();
  });
  it('gets a name a file can have', () => {
    expect(nameFor({ ...shown, what: '燈塔: 白天/晚上?' })).toBe('燈塔 白天 晚上.webp');
    expect(nameFor({ ...shown, what: '..' })).toBe('圖片.webp');
  });
});

describe('where pictures come from', () => {
  it('is the open web only', () => {
    expect(open('https://a.example/x.png').href).toBe('https://a.example/x.png');
    for (const u of ['http://a.example/x.png', 'file:///etc/passwd', 'https://localhost/x', 'https://127.0.0.1/x', 'https://2130706433/x', 'https://[::1]/x', 'https://router.local/x', 'https://nas/x', 'https://a.example:8443/x', 'https://me:pw@a.example/x', 'x']) expect(() => open(u), u).toThrow();
  });
  it('takes the picture a page puts forward, and keeps the page as its source', async () => {
    const web: Record<string, Got> = {
      'https://a.example/p': { type: 'text/html; charset=utf-8', data: new TextEncoder().encode('<meta property="og:image" content="/i.png">'), url: 'https://a.example/p' },
      'https://a.example/i.png': { type: 'image/png', data: bytes('png'), url: 'https://a.example/i.png' },
      'https://a.example/none': { type: 'text/html', data: new TextEncoder().encode('<p>'), url: 'https://a.example/none' },
    };
    const get = async (u: string) => web[u]!;
    expect(await fromWeb({ what: 'x', url: 'https://a.example/p' }, signal, get)).toEqual({ data: bytes('png'), web: 'https://a.example/p' });
    expect(await fromWeb({ what: 'x', url: 'https://a.example/i.png' }, signal, get)).toMatchObject({ web: 'https://a.example/i.png' });
    expect(await fromWeb({ what: 'x', url: 'https://a.example/i.png', page: 'javascript:alert(1)' }, signal, get)).toMatchObject({ web: 'https://a.example/i.png' });
    await expect(fromWeb({ what: 'x', url: 'https://a.example/none' }, signal, get)).rejects.toThrow('代表圖');
  });
  it('is never outside a working folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'show-'));
    mkdirSync(join(root, '報表/sub'), { recursive: true });
    writeFileSync(join(root, '報表/sub/a.png'), bytes('png'));
    writeFileSync(join(root, 'secret.png'), bytes('png'));
    const folder = join(root, '報表');
    expect(fromFolder([folder], 'sub/a.png')).toEqual({ data: bytes('png'), path: '報表／sub／a.png' });
    expect(() => fromFolder([folder], '../secret.png')).toThrow('外面');
    expect(() => fromFolder([folder], 'none.png')).toThrow('沒有');
    expect(() => fromFolder([folder], 'sub')).toThrow('沒有');
    if (process.platform !== 'win32') { symlinkSync(join(root, 'secret.png'), join(folder, 'l.png')); expect(() => fromFolder([folder], 'l.png')).toThrow('外面'); }
  });
});

describe('pictures in her answer', () => {
  it('stand at the end, are kept, and stay out of a talk from before', () => {
    const parts = compose('看這張', [], [], [], [], [shown]);
    expect(parts.map((p) => p.type)).toEqual(['text', 'pictures']);
    expect(wordsOf({ parts })).toContain('燈塔');
    const m = cleanMessages([{ id: '1', who: 'her', parts, state: 'done' }]);
    expect(m[0]!.parts).toEqual(parts);
    expect(compose('看', [], [], [])).toHaveLength(1);
  });
  it('are cleaned when they come from the file', () => {
    expect(cleanShown([{ ...shown, file: '../x.png' }, { ...shown, width: 0 }, null])).toEqual([]);
    expect(cleanShown([{ ...shown, web: 'javascript:alert(1)' }])[0]).not.toHaveProperty('web');
    expect(cleanShown(Array(9).fill(shown))).toHaveLength(5);
  });
  it('come up in the bubble under her last words, once she is done', () => {
    const s = new Speaker();
    s.begin(); s.say(['這是燈塔。']); s.pictures(['a.png']);
    for (let i = 0; i < 20; i++) expect(s.tick(0.05).bubble).not.toHaveProperty('pictures');
    s.end();
    expect(s.tick(0.05).bubble).toMatchObject({ kind: 'say', text: '這是燈塔。', pictures: ['a.png'] });
    s.begin(); s.say(['好。']); s.end(); s.next();
    expect(s.tick(0.05).bubble).not.toHaveProperty('pictures');
  });
});

type Tools = { show?: (all: ShowWish[]) => Promise<string>; assign: (x: Handed[]) => Promise<string> };
const said = (text: string): Outcome => ({ text, session: null, problem: null });

async function desk(settings: object) {
  h.root = mkdtempSync(join(tmpdir(), 'show-'));
  mkdirSync(join(h.root, 'secretary'));
  mkdirSync(join(h.root, 'work'));
  writeFileSync(join(h.root, 'work/a.png'), bytes('png'));
  writeFileSync(join(h.root, 'secretary/settings.json'), JSON.stringify(settings));
  const { Desk } = await import('../src/main/secretary/desk');
  const none = () => {};
  const cues: Cue[] = [];
  const d = new Desk({ desk: none, chat: none, cue: (c) => cues.push(c), openChat: none, openPlans: none, openBots: none, runs: none, news: none, changed: none, fleet: none, window: () => null });
  return { d, cues, kept: () => (existsSync(join(h.root, 'secretary/pictures')) ? readdirSync(join(h.root, 'secretary/pictures')) : []) };
}
const last = (c: Chat) => c.messages.at(-1)!.parts;

describe('a helper with a folder', () => {
  it('shows what is in there, at most five, and the file goes with the talk', async () => {
    const { d, cues, kept } = await desk({ web: false, bots: [{ id: 'b', name: '小理', on: true, folder: 'x' }] });
    d.settings = { ...d.settings, bots: d.settings.bots.map((b) => ({ ...b, folder: join(h.root, 'work') })) };
    let report = '';
    h.run = async (j) => {
      const job = j as Job;
      if (job.folder) {
        const server = job.servers!['show'] as unknown as { instance: { _registeredTools: Record<string, { handler: (a: unknown, x: unknown) => Promise<{ content: { text: string }[] }> }> } };
        const all = [{ what: '圖表', file: 'a.png' }, { what: '外面', file: '../secretary/settings.json' }, ...Array(6).fill({ what: '再一張', file: 'a.png' })];
        await server.instance._registeredTools['show_picture']!.handler({ pictures: all }, {});
        return said('做好了');
      }
      const t = job.servers!['desk'] as unknown as Tools;
      expect(t.show).toBeUndefined();
      report = await t.assign([{ bot: '小理', task: 't' }]);
      return said('這是圖表。');
    };
    await d.say('看圖表');
    expect(report).toContain('圖表：貼好了');
    expect(report).toContain('外面：沒貼成');
    expect(report).toContain('放不下');
    const p = last(d.chat()).at(-1)!;
    expect(p).toMatchObject({ type: 'pictures', pictures: [{ what: '圖表', path: 'work／a.png', width: 40, height: 24 }, {}, {}, {}, {}] });
    expect(kept()).toHaveLength(5);
    const file = p.type === 'pictures' ? p.pictures[0]!.file : '';
    expect(d.file('said', file)).toContain(file);
    expect(d.file('said', 'none.png')).toBeNull();
    expect(cues.filter((c) => c.type === 'pictures').at(-1)).toMatchObject({ files: expect.arrayContaining([file]) });
    // the next message leaves them alone
    h.run = async () => said('好');
    await d.say('謝謝');
    expect(kept()).toHaveLength(5);
    d.do({ type: 'fresh' });
    expect(kept()).toHaveLength(0);
  });
});

describe('what she is told', () => {
  const bot = (x: Partial<Bot>) => ({ id: 'b', name: '小理', skill: '', style: '', ability: 'think', model: 'auto', effort: 'auto', on: true, folder: null, more: [], mode: 'plan', write: false, ...x }) as Bot;
  it('fits what she can do', () => {
    expect(secretaryPrompt({ ...DEFAULT_SETTINGS, web: true, bots: [] })).toContain('show_picture');
    expect(secretaryPrompt({ ...DEFAULT_SETTINGS, web: false, bots: [bot({})] })).toContain('沒辦法貼圖');
    const p = secretaryPrompt({ ...DEFAULT_SETTINGS, web: false, bots: [bot({ folder: '/x' })] });
    expect(p).toContain('工作目錄裡的圖');
    expect(p).not.toContain('show_picture');
    expect(botPrompt(bot({}))).not.toContain('show_picture');
  });
});
