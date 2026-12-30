import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Job } from '../src/main/secretary/claude';
import { changed, cleanReminder, cleanReminders, overOf, left, momentOf, ring, spoken, tidy, type Reminder, type RemindWish } from '../src/shared/remind';
import { cleanMessages, compose, DEFAULT_SETTINGS, secretaryPrompt, wordsOf } from '../src/shared/secretary';
import { cleanFigureWindow } from '../src/shared/settings';

const h = vi.hoisted(() => ({ root: '', run: null as unknown as (j: unknown) => Promise<unknown> }));
vi.mock('electron', () => ({ app: { getPath: () => h.root }, net: { isOnline: () => true }, powerMonitor: { on: () => {} }, powerSaveBlocker: { start: () => 1, stop: () => {} }, dialog: {}, shell: {} }));
vi.mock('../src/main/secretary/claude', () => ({ deskServer: (_: unknown, does: unknown) => does, forget: async () => {}, run: (j: unknown) => h.run(j) }));
vi.mock('../src/main/secretary/cli', () => ({ findClaude: async () => '/claude', account: async () => ({ state: 'ready', account: 'x' }) }));

const MIN = 60_000;
const noon = new Date(2026, 11, 29, 12, 0, 20).getTime();
const at = (h: number, m: number, d = 29) => new Date(2026, 11, d, h, m).getTime();
const r = (p: Partial<Reminder>): Reminder => ({ id: 'a', what: '關火', say: '該關火囉！', at: noon, state: 'set', late: false, ...p });

describe('when it is meant for', () => {
  it('counts minutes from when it was said, not from when Claude answered', () => {
    expect(momentOf({ minutes: 10 }, noon, noon + 8000)).toBe(noon + 10 * MIN);
    expect(momentOf({ minutes: 0.5 }, noon)).toBe(noon + 30_000);
    expect(momentOf({ minutes: 0.1 }, noon, noon + 9000)).toBe(noon + 9000);
  });
  it('takes the next such time of day, or that of a given day', () => {
    expect(momentOf({ time: '15:00' }, noon)).toBe(at(15, 0));
    expect(momentOf({ time: '9:30' }, noon)).toBe(at(9, 30, 30));
    expect(momentOf({ time: '09:30', date: '2026-12-31' }, noon)).toBe(at(9, 30, 31));
  });
  it('refuses what cannot be', () => {
    for (const w of [{}, { minutes: 0 }, { minutes: -5 }, { minutes: 5, time: '12:30' }, { time: '25:00' }, { time: '11:00', date: '2026-12-29' }, { time: '11:00', date: '2026-02-30' }, { date: '2026-12-31' }, { minutes: 60 * 24 * 400 }]) expect(typeof momentOf(w, noon), JSON.stringify(w)).toBe('string');
  });
  it('is told in words', () => {
    expect([30_000, 9.2 * MIN, 190 * MIN, 120 * MIN, 3000 * MIN].map(left)).toEqual(['不到 1 分鐘', '還有 10 分鐘', '還有 3 小時 10 分', '還有 2 小時', '還有 2 天']);
  });
});

describe('its time', () => {
  it('comes once, and says so when it was missed', () => {
    const all = [r({}), r({ id: 'b', at: noon + MIN }), r({ id: 'c', state: 'off' })];
    expect(ring(all, noon - 1)).toBe(all);
    const now = ring(all, noon + 1000);
    expect(now.map((x) => x.state)).toEqual(['due', 'set', 'off']);
    expect(ring(now, noon + 2000)).toBe(now);
    expect(spoken(now[0]!, noon)).toBe('該關火囉！');
    const late = ring(all, noon + 24 * 60 * MIN)[0]!;
    expect(late.late).toBe(true);
    expect(spoken(late, noon + 24 * 60 * MIN)).toBe('昨天 12:00 沒能叫到你，要提醒的是：關火');
  });
  it('is kept in a file that may be broken', () => {
    expect(cleanReminders([r({}), { id: 'x' }, null, 5, { ...r({}), at: 'soon' }, { ...r({}), state: 'gone' }])).toEqual([r({})]);
    expect(cleanReminders(null)).toEqual([]);
    expect(tidy([r({ state: 'told' }), r({ state: 'due' }), r({})], noon + 48 * 60 * MIN).map((x) => x.state)).toEqual(['due', 'set']);
  });
});

describe('by hand', () => {
  it('keeps her words only while they still fit', () => {
    expect(changed(r({}), '關火', noon + MIN)).toMatchObject({ say: '該關火囉！', at: noon + MIN });
    expect(changed(r({ say: '12:00 了，關火！' }), '關火', noon + MIN).say).toBe('');
    expect(changed(r({}), '關瓦斯', noon)).toMatchObject({ what: '關瓦斯', say: '' });
    expect(spoken(changed(r({}), '關瓦斯', noon), noon)).toBe('時間到了：關瓦斯');
  });
  it('lists what is over for a day from when it ended, whenever it was for', () => {
    const off = r({ state: 'off', at: noon + 9000 * MIN, end: noon });
    expect(overOf([r({ id: 'b', state: 'told', end: noon - MIN }), off, r({})], noon + MIN).map((x) => x.id)).toEqual(['a', 'b']);
    expect(overOf([off], noon + 25 * 60 * MIN)).toEqual([]);
    // written by an older version
    expect(cleanReminder({ ...off, end: undefined }, noon)!.end).toBe(noon);
  });
  it('is added and changed without Claude, and the talk shows it', async () => {
    const { d, say, cards, kept } = await desk();
    await say((t) => t.remind({ what: '關火', say: '該關火囉！', minutes: 10 }));
    const id = cards()[0]!.id;
    const at = Date.now() + 20 * MIN;
    d.do({ type: 'remind.set', id, what: ' 關瓦斯 ', at });
    expect(cards()).toMatchObject([{ what: '關瓦斯', at, state: 'set' }]);
    d.do({ type: 'remind.add', what: '拿外送', at: at + MIN });
    expect(d.view().reminders.map((x) => x.what)).toEqual(['關瓦斯', '拿外送']);
    for (const bad of [Date.now() - 1, NaN, Date.now() + 400 * 24 * 60 * MIN]) { d.do({ type: 'remind.add', what: 'x', at: bad }); d.do({ type: 'remind.set', id, what: 'x', at: bad }); }
    d.do({ type: 'remind.add', what: '  ', at });
    d.do({ type: 'remind.off', id });
    d.do({ type: 'remind.set', id, what: 'x', at });
    expect(kept().map((x) => [x.what, x.state])).toEqual([['關瓦斯', 'off'], ['拿外送', 'set']]);
  });
});

describe('in the talk', () => {
  it('stands after the words and survives the file', () => {
    const parts = compose('[[平常]]好，12:00 提醒你。', [], [], [], [r({})]);
    expect(parts.map((p) => p.type)).toEqual(['text', 'remind']);
    expect(cleanMessages(JSON.parse(JSON.stringify([{ id: '1', who: 'her', at: 1, state: 'done', problem: null, parts }])))[0]!.parts).toEqual(parts);
    expect(cleanMessages([{ id: '1', who: 'her', parts: [{ type: 'remind', remind: { id: 'x' } }] }])[0]!.parts).toEqual([]);
    expect(wordsOf({ parts })).toContain('關火');
  });
  it('is known to her, also without helpers', () => {
    const p = secretaryPrompt({ ...DEFAULT_SETTINGS, bots: [] }, new Date(noon), [], [r({}), r({ id: 'gone', state: 'told' })]);
    expect(p).toContain('id a：');
    expect(p).not.toContain('id gone');
    expect(p).toContain('remind 工具');
    expect(p).not.toContain('schedule');
  });
  it('makes a sound unless that was turned off; older files say nothing about it', () => {
    expect(cleanFigureWindow({ visible: true }).chime).toBe(true);
    expect(cleanFigureWindow({ chime: false }).chime).toBe(false);
  });
});

type Does = { remind: (w: RemindWish) => string; unremind: (id: string) => string };
async function desk(files: Record<string, unknown> = {}, root = mkdtempSync(join(tmpdir(), 'remind-'))) {
  h.root = root;
  mkdirSync(join(root, 'secretary'), { recursive: true });
  for (const [n, v] of Object.entries(files)) writeFileSync(join(root, 'secretary', n), JSON.stringify(v));
  const { Desk } = await import('../src/main/secretary/desk');
  const none = () => {};
  const news = vi.fn();
  const d = new Desk({ desk: none, chat: none, cue: none, openChat: none, openPlans: none, openBots: none, runs: none, news, changed: none, fleet: none, window: () => null });
  const cards = () => d.chat().messages.flatMap((m) => m.parts.flatMap((p) => (p.type === 'remind' ? [p.remind] : [])));
  /** She is told something and uses her tools. */
  const say = async (does: (t: Does) => string) => {
    let back = '';
    h.run = async (j) => { back = does((j as Job).servers!['desk'] as unknown as Does); return { text: '好。', session: null, problem: null }; };
    d.do({ type: 'say', text: '提醒我' });
    await vi.waitFor(() => expect(d.chat().busy).toBe(false));
    return back;
  };
  return { d, root, news, cards, say, kept: () => JSON.parse(readFileSync(join(root, 'secretary/reminders.json'), 'utf8')) as Reminder[] };
}

describe('from asking to being reminded', () => {
  afterEach(() => { vi.useRealTimers(); });
  it('is set, called out, put off, and heard', async () => {
    const { d, say, cards, news, kept } = await desk();
    expect(await say((t) => t.remind({ what: '關火', say: '該關火囉！', minutes: 10 }))).toMatch(/^設好了(?!.*氣泡)/);
    expect(cards()).toMatchObject([{ what: '關火', state: 'set' }]);
    expect(kept()).toHaveLength(1);
    const id = cards()[0]!.id;
    vi.useFakeTimers({ now: Date.now() });
    d.begin();
    vi.advanceTimersByTime(9 * MIN);
    expect(d.news).toBeNull();
    vi.advanceTimersByTime(MIN + 1000);
    expect(d.news).toMatchObject({ id, text: '該關火囉！', remind: true, more: 0 });
    expect(news).toHaveBeenCalled();
    expect(kept()[0]!.state).toBe('due');
    d.do({ type: 'remind.later', id });
    expect(d.news).toBeNull();
    vi.advanceTimersByTime(5 * MIN + 1000);
    expect(d.news).toMatchObject({ id });
    d.do({ type: 'remind.seen', id });
    expect(d.news).toBeNull();
    expect(cards()).toMatchObject([{ state: 'told' }]);
    vi.advanceTimersByTime(60 * MIN);
    expect(d.news).toBeNull();
  });
  it('can be called off by hand or in words', async () => {
    const { d, say, cards } = await desk();
    await say((t) => { t.remind({ what: '一', say: '一', minutes: 5 }); return t.remind({ what: '二', say: '二', minutes: 6 }); });
    d.do({ type: 'remind.off', id: cards()[0]!.id });
    expect(cards().map((c) => c.state)).toEqual(['off', 'set']);
    expect(await say((t) => t.unremind(cards()[1]!.id))).toBe('取消了。');
    expect(cards().map((c) => c.state)).toEqual(['off', 'off']);
    expect(await say((t) => t.unremind('nothing'))).toMatch(/^沒有/);
    expect(await say((t) => t.remind({ what: '三', say: '三', time: '99:00' }))).toMatch(/沒有設/);
    expect(cards()).toHaveLength(2);
  });
  it('is made up for after the program was closed, and stays until it is heard', async () => {
    const old = r({ at: Date.now() - 30 * MIN });
    const talk = { session: null, messages: [{ id: '1', who: 'her', at: 1, state: 'done', problem: null, parts: [{ type: 'remind', remind: old }, { type: 'remind', remind: r({ id: 'lost' }) }] }] };
    const { d, cards, root } = await desk({ 'reminders.json': [old], 'chat.json': talk });
    // one that is in the talk only will never come
    expect(cards().map((c) => c.state)).toEqual(['set', 'off']);
    vi.useFakeTimers({ now: Date.now() });
    d.begin();
    vi.advanceTimersByTime(1000);
    expect(d.news!.text).toContain('沒能叫到你');
    vi.useRealTimers();
    expect((await desk({}, root)).d.news).toMatchObject({ id: 'a', remind: true });
  });
  it('outlives a new talk, and leaves files of older versions alone', async () => {
    const { d, say, root } = await desk({ 'settings.json': { persona: { name: '阿光' } }, 'chat.json': { session: 's', messages: [{ id: '1', who: 'me', text: '舊的' }] } });
    expect(d.settings.persona.name).toBe('阿光');
    expect(d.chat().messages).toHaveLength(1);
    expect(existsSync(join(root, 'secretary/reminders.json'))).toBe(false);
    await say((t) => t.remind({ what: '關火', say: '關火', minutes: 10 }));
    d.do({ type: 'fresh' });
    expect(d.chat().messages).toEqual([]);
    vi.useFakeTimers({ now: Date.now() });
    d.begin();
    vi.advanceTimersByTime(11 * MIN);
    expect(d.news).toMatchObject({ remind: true });
  });
  it('does not ring while the secretary is not used', async () => {
    const { d } = await desk({ 'reminders.json': [r({ at: Date.now() - 1000 })] });
    d.rest();
    vi.useFakeTimers({ now: Date.now() });
    d.begin();
    vi.advanceTimersByTime(5000);
    expect(d.news).toBeNull();
  });
});
