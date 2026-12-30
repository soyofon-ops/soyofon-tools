import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Job, NewBot, OtherBot, Outcome } from '../src/main/secretary/claude';
import { askBot, cleanMessages, cleanTraits, DEFAULT_SETTINGS, MAX_BOTS, secretaryPrompt, wholeOf } from '../src/shared/secretary';

const h = vi.hoisted(() => ({ root: '', run: null as unknown as (j: unknown) => Promise<unknown>, picks: [] as string[], told: [] as string[] }));
vi.mock('electron', () => ({ app: { getPath: () => h.root }, net: { isOnline: () => true }, powerMonitor: { on: () => {} }, powerSaveBlocker: { start: () => 1, stop: () => {} }, dialog: { showOpenDialog: async () => ({ filePaths: h.picks.splice(0, 1) }), showErrorBox: (t: string) => h.told.push(t) }, shell: {} }));
vi.mock('../src/main/secretary/claude', () => ({ deskServer: (_: unknown, does: unknown) => does, forget: async () => {}, run: (j: unknown) => h.run(j) }));
vi.mock('../src/main/secretary/cli', () => ({ findClaude: () => '/claude', account: async () => ({ in: true, words: 'x' }) }));

const until = async <T>(f: () => T | null | undefined | false): Promise<T> => { for (let i = 0; i < 400; i++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } throw new Error('never came'); };
type Does = { remind: (w: { what: string; minutes: number }) => string; addBot: (w: NewBot) => Promise<string>; changeBot: (w: OtherBot) => Promise<string> };
let opened = 0;
beforeEach(() => { h.picks = []; h.told = []; opened = 0; });

async function desk(bots: Record<string, unknown>[] = [{ id: 'find', name: '小研', skill: '查資料', style: '附來源', ability: 'web' }]) {
  h.root = mkdtempSync(join(tmpdir(), 'bots-'));
  for (const d of ['secretary', 'work']) mkdirSync(join(h.root, d));
  writeFileSync(join(h.root, 'secretary/settings.json'), JSON.stringify({ bots }));
  const { Desk } = await import('../src/main/secretary/desk');
  const none = () => {};
  return new Desk({ desk: none, chat: none, cue: none, openChat: none, openPlans: none, openBots: () => { opened++; }, runs: none, news: none, changed: none, fleet: none, window: () => null });
}
type D = Awaited<ReturnType<typeof desk>>;
/** She uses the tool; the user gives the answer, if it is asked for. What the tool says comes back. */
async function use(d: D, what: (does: Does) => Promise<string>, answer?: string, before?: () => void, to?: string[]): Promise<string> {
  let got = '';
  h.run = async (j): Promise<Outcome> => { got = await what((j as Job).servers!['desk'] as unknown as Does); return { text: got, session: null, problem: null }; };
  d.do({ type: 'say', text: 'go', ...(to ? { to } : {}) });
  if (answer) { const a = await until(() => d.ask); before?.(); d.do({ type: 'answer', id: a.id, answers: [answer] }); }
  await until(() => !d.chat().busy);
  return got;
}
const trip: NewBot = { name: '小遊', skill: '排行程', style: '價格用台幣', ability: 'web' };
const code: NewBot = { name: '小碼', skill: '看程式', style: '', ability: 'think', folder: true };

describe('a helper she adds', () => {
  it('is there only after a yes, just as it was shown', async () => {
    const d = await desk();
    expect(await use(d, (x) => x.addBot(trip), '就這樣新增', () => { expect(d.settings.bots).toHaveLength(1); expect(d.ask!.bot).toMatchObject(trip); })).toContain('新增好了');
    expect(d.settings.bots[1]).toMatchObject({ ...trip, folder: null, mode: 'plan', on: true, model: 'auto' });
    expect(d.chat().messages.at(-1)!.parts.find((p) => p.type === 'ask')).toMatchObject({ type: 'ask', asks: [{ answer: '就這樣新增', bot: { name: '小遊' } }] });
  });
  it('is not added after a no, other words, or a stop', async () => {
    const d = await desk();
    expect(await use(d, (x) => x.addBot(trip), '先不要')).toContain('沒有新增');
    expect(await use(d, (x) => x.addBot(trip), '叫小旅好了')).toContain('叫小旅好了');
    const p = use(d, (x) => x.addBot(trip));
    await until(() => d.ask);
    d.do({ type: 'stop' });
    await p;
    expect(d.settings.bots).toHaveLength(1);
  });
  it('can be answered with a reminder in the same reply, and each question knows its own card', async () => {
    const d = await desk();
    const parts = () => d.chat().messages.at(-1)!.parts;
    const ids = () => parts().flatMap((p) => (p.type === 'ask' ? p.asks.map((x) => x.id) : []));
    await use(d, async (x) => { x.remind({ what: '關火', minutes: 10 }); return (await Promise.all([x.addBot(trip), x.addBot({ ...trip, name: '小食' })])).join(); }, '就這樣新增', () => {
      expect(parts().at(-1)!.type).toBe('remind');
      expect(ids()).toHaveLength(2);
      expect(ids()[0]).toBe(d.ask!.id);
      const first = d.ask!.id;
      void until(() => d.ask && d.ask.id !== first && d.ask).then((a) => { expect(ids()).toEqual([undefined, a.id]); d.do({ type: 'answer', id: a.id, answers: ['先不要'] }); });
    });
    expect(ids()).toEqual([undefined, undefined]);
    expect(d.settings.bots.map((b) => b.name)).toEqual(['小研', '小遊']);
  });
  it('gets the folder the user picks, only looks, and is not added without one', async () => {
    const d = await desk();
    expect(await use(d, (x) => x.addBot(code), '新增，選工作目錄')).toContain('沒有選工作目錄');
    expect(d.settings.bots).toHaveLength(1);
    // the home folder is too much, so the user is asked again
    h.picks = [h.root, join(h.root, 'work')];
    await use(d, (x) => x.addBot({ ...code, ability: 'web' }), '新增，選工作目錄');
    expect(h.told).toEqual(['這個範圍太大了']);
    expect(d.settings.bots[1]).toMatchObject({ name: '小碼', folder: join(h.root, 'work'), mode: 'plan', ability: 'think' });
  });
  it('opens in the settings when the user wants to change it', async () => {
    const d = await desk();
    await use(d, (x) => x.addBot(trip), '我要改一下');
    expect(opened).toBe(1);
    expect(d.view().opening).toBe(d.settings.bots[1]!.id);
    d.do({ type: 'bot.opened' });
    expect(d.view().opening).toBeNull();
  });
  it('needs a name of its own and room for it, also when that changed in the meantime', async () => {
    const d = await desk();
    expect(await use(d, (x) => x.addBot({ ...trip, name: ' 小研 ' }))).toContain('已經有叫');
    expect(await use(d, (x) => x.addBot({ ...trip, skill: '\u200b ' }))).toContain('都要寫');
    expect(await use(d, (x) => x.addBot(trip), '就這樣新增', () => d.do({ type: 'bot.set', id: 'find', patch: { name: '小遊' } }))).toContain('已經有叫');
    const full = await desk(Array.from({ length: MAX_BOTS }, (_, i) => ({ id: `b${i}`, name: `b${i}` })));
    expect(await use(full, (x) => x.addBot(trip))).toContain('最多');
  });
});

describe('a helper she changes', () => {
  it('gets only what was asked for', async () => {
    const d = await desk();
    const before = d.settings.bots[0]!;
    await use(d, (x) => x.changeBot({ bot: '小研', style: '用表格回答', skill: '查資料' }), '就這樣改', () => expect(d.ask!.bot!.was).toEqual({ style: '附來源' }));
    expect(d.settings.bots).toEqual([{ ...before, style: '用表格回答' }]);
  });
  it('keeps its folder and what it may do there', async () => {
    const d = await desk([{ id: 'a', name: '小程', skill: 's', folder: '/w', more: ['/v'], mode: 'edits' }]);
    expect(await use(d, (x) => x.changeBot({ bot: '小程', ability: 'web' }))).toContain('沒有改');
    await use(d, (x) => x.changeBot({ bot: '小程', name: '小碼', ...({ mode: 'auto', folder: '/' }) }), '就這樣改');
    expect(d.settings.bots[0]).toMatchObject({ name: '小碼', folder: '/w', more: ['/v'], mode: 'edits' });
  });
  it('is compared with how it is now, also when it was chosen with @ before the user changed it', async () => {
    const d = await desk();
    const change = async (x: Does) => { d.do({ type: 'bot.set', id: 'find', patch: { name: '小查', style: '我寫的' } }); return x.changeBot({ bot: '小研', style: '新的' }); };
    expect(await use(d, change, '就這樣改', () => expect(d.ask!.bot).toMatchObject({ name: '小查', was: { style: '我寫的' } }), ['find'])).toContain('改好了');
    expect(d.settings.bots[0]).toMatchObject({ name: '小查', style: '新的' });
    expect(await use(d, async (x) => { d.do({ type: 'bot.remove', id: 'find' }); return x.changeBot({ bot: '小查', style: 'x' }); }, undefined, undefined, ['find'])).toContain('沒有這個');
  });
  it('stays as it is after a no, without a difference, or when the user changed it first', async () => {
    const d = await desk();
    expect(await use(d, (x) => x.changeBot({ bot: '小研', name: '小查' }), '先不要')).toContain('沒有改');
    expect(await use(d, (x) => x.changeBot({ bot: '小研', style: '附來源' }))).toContain('和現在一樣');
    expect(await use(d, (x) => x.changeBot({ bot: '沒有', style: 'x' }))).toContain('沒有這個');
    expect(await use(d, (x) => x.changeBot({ bot: '小研', style: '新的' }), '就這樣改', () => d.do({ type: 'bot.set', id: 'find', patch: { style: '我寫的' } }))).toContain('沒有改');
    expect(d.settings.bots[0]).toMatchObject({ name: '小研', style: '我寫的' });
  });
});

describe('the words around it', () => {
  it('says all that changes, and ends with the question', () => {
    const c = { name: '小查', skill: 's', style: '', ability: 'web' as const, folder: false, was: { name: '小研', style: 'x', ability: 'think' as const } };
    expect(askBot(c)).toBe('小研要改成：\n名稱：小查\n做事方式：（沒有寫）\n能做什麼：能上網查\n這樣改可以嗎？');
  });
  it('shows all of it in the bubble, however long', () => {
    const long = `第一段${'長'.repeat(1500)}\n\n最後一段`;
    const bot = { name: '小遊', skill: '技'.repeat(300), style: long, ability: 'web' as const, folder: false };
    expect(wholeOf({ bot })!.rows).toEqual([{ label: '專長', text: bot.skill }, { label: '做事方式', text: long }, { label: '能做什麼', text: '能上網查' }]);
    expect(wholeOf({ bot: { ...bot, was: { style: '舊的' } } })).toEqual({ head: '小遊要改成：', rows: [{ label: '做事方式', text: long, was: '舊的' }] });
    expect(wholeOf({ plan: { bot: '小遊', time: '08:00', when: '每天', task: long, first: 'x' } })!.rows[0]!.text).toBe(long);
    expect(wholeOf({})).toBeNull();
  });
  it('tells her how a helper works with its lines as they are, since she writes all of it anew', () => {
    const bots = [{ ...DEFAULT_SETTINGS.bots[0]!, style: '一\n\n- 二\n- 三' }];
    expect(secretaryPrompt({ ...DEFAULT_SETTINGS, bots })).toContain('一\n\n- 二\n- 三');
  });
  it('leaves out what cannot be seen', () => expect(cleanTraits({ name: '小\u202e遊\n', style: 'a\r\nb\u200b' })).toEqual({ name: '小遊', style: 'a\nb' }));
  it('keeps the card in the talk, and reads talks from before', () => {
    const bot = { name: 'n', skill: 's', style: '', ability: 'think', folder: false, was: { style: 'old' } };
    const talk = (a: object) => cleanMessages([{ id: 'x', who: 'her', at: 1, state: 'done', parts: [{ type: 'ask', asks: [{ question: 'q', answer: 'a', ...a }] }] }])[0]!.parts[0];
    expect(talk({ bot })).toEqual({ type: 'ask', asks: [{ question: 'q', answer: 'a', bot }] });
    expect(talk({})).toEqual({ type: 'ask', asks: [{ question: 'q', answer: 'a' }] });
  });
  it('tells her about the tools, also without any helpers', () => {
    expect(secretaryPrompt(DEFAULT_SETTINGS)).toContain('change_bot');
    const none = secretaryPrompt({ ...DEFAULT_SETTINGS, bots: [] });
    expect(none).toContain('add_bot');
    expect(none).not.toContain('change_bot');
  });
});
