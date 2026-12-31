import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Desk as DeskView } from '../src/shared/secretary';
import { levelOf, readUsage, sayAge, sayReset } from '../src/shared/usage';

const h = vi.hoisted(() => ({ root: '', ask: null as unknown as () => Promise<unknown>, account: { in: true, words: 'x' } as unknown }));
vi.mock('electron', () => ({ app: { getPath: () => h.root }, net: {}, powerMonitor: { on: () => {} }, powerSaveBlocker: {}, dialog: {}, shell: {} }));
vi.mock('../src/main/secretary/claude', () => ({ askUsage: () => h.ask() }));
vi.mock('../src/main/secretary/cli', () => ({ findClaude: () => '/claude', account: async () => h.account }));

const answer = (used: number) => ({ subscription_type: 'max', rate_limits_available: true, rate_limits: { five_hour: { utilization: used, resets_at: '2027-01-01T06:00:00Z' }, seven_day: { utilization: 61.7, resets_at: null }, seven_day_opus: null, model_scoped: [{ display_name: 'Opus', utilization: 24, resets_at: null }, { display_name: 'Fable', utilization: null, resets_at: null }] } });

describe('reading the answer', () => {
  it('lists the limits that there are', () => {
    const u = readUsage(answer(38), 5)!;
    expect(u.plan).toBe('Max');
    expect(u.meters.map((m) => [m.name, m.used])).toEqual([['目前這 5 小時', 38], ['這一週', 61], ['這一週的 Opus', 24]]);
    expect(u.meters[0]!.resets).toBe(Date.parse('2027-01-01T06:00:00Z'));
  });
  it('keeps the row of the 5 hours when it has no number', () => {
    const week = { utilization: 60, resets_at: '2027-01-03T18:00:00Z' };
    for (const five_hour of [undefined, null, {}, { utilization: null, resets_at: null }]) {
      const u = readUsage({ rate_limits_available: true, rate_limits: { five_hour, seven_day: week } }, 0)!;
      expect(u.meters.map((m) => [m.name, m.used, m.resets])).toEqual([['目前這 5 小時', null, null], ['這一週', 60, Date.parse(week.resets_at)]]);
    }
    const read = (five_hour: unknown) => readUsage({ rate_limits: { five_hour, seven_day: week } }, 0)!.meters[0];
    expect(read({ utilization: null, utilization_precise: 12.6, resets_at: null })).toMatchObject({ used: 12 });
    expect(read({ utilization: 0, resets_at: null })).toMatchObject({ used: 0, resets: null });
    expect(read({ utilization: null, resets_at: '2027-01-01T06:00:00Z' })).toMatchObject({ used: null, resets: Date.parse('2027-01-01T06:00:00Z') });
  });
  it('knows the plan without a limit for 5 hours', () => {
    const read = (subscription_type: string, five_hour: unknown) => readUsage({ subscription_type, rate_limits: { five_hour, seven_day: { utilization: 63, resets_at: null } } }, 0)!;
    expect(read('max', null)).toMatchObject({ plan: 'Ultra', meters: [{ id: 'week', used: 63 }] });
    expect(read('max', null).meters).toHaveLength(1);
    // a plan that has the limit, or an answer that only lacks the number
    for (const u of [read('pro', null), read('max', { utilization: null, resets_at: null }), read('max', { utilization: 5, resets_at: null })]) expect(u.meters.map((m) => m.id)).toEqual(['five', 'week']);
    expect(read('max', { utilization: 5, resets_at: null }).plan).toBe('Max');
  });
  it('names a model once', () => {
    const a = answer(1);
    expect(readUsage({ ...a, rate_limits: { ...a.rate_limits, seven_day_opus: { utilization: 9, resets_at: null } } }, 0)!.meters.filter((m) => m.name.includes('Opus')).map((m) => m.used)).toEqual([9]);
  });
  it('tells no limits from no answer', () => {
    expect(readUsage({ rate_limits_available: false, rate_limits: null }, 0)!.none).toBe(true);
    for (const v of [null, 'x', {}, { rate_limits_available: true, rate_limits: null }, { rate_limits: { five_hour: { utilization: '3' } } }]) expect(readUsage(v, 0)).toBeNull();
  });
});

describe('words', () => {
  const now = new Date(2026, 11, 29, 10, 48).getTime();
  it('says when it starts over', () => {
    expect(sayReset(new Date(2026, 11, 29, 14, 0).getTime(), now)).toBe('下午 2:00 恢復，還有 3 小時 12 分');
    expect(sayReset(new Date(2026, 11, 29, 11, 48).getTime(), now)).toBe('上午 11:48 恢復，還有 1 小時');
    expect(sayReset(new Date(2027, 0, 1, 9, 0).getTime(), now)).toBe('1 月 1 日 週五 上午 9:00 恢復');
    expect(sayReset(now - 1, now)).toContain('已經恢復');
    expect(sayReset(null, now)).toBe('');
  });
  it('says how old and how full', () => {
    expect([0, 120_000, 7_200_000].map((x) => sayAge(now - x, now))).toEqual(['剛剛更新', '2 分鐘前更新', '2 小時前更新']);
    expect([79, 80, 99, 100].map(levelOf)).toEqual(['fine', 'near', 'near', 'full']);
  });
});

describe('the desk', () => {
  it('keeps the numbers over a failure and drops them with the sign-in', async () => {
    h.root = mkdtempSync(join(tmpdir(), 'usage-'));
    mkdirSync(join(h.root, 'secretary'));
    const { Desk } = await import('../src/main/secretary/desk');
    const none = () => {};
    let view!: DeskView;
    const desk = new Desk({ desk: (d) => { view = d; }, chat: none, cue: none, openChat: none, openPlans: none, openBots: none, runs: none, news: none, changed: none, fleet: none, window: () => null });
    const asked = vi.fn();
    h.ask = async () => { asked(); return answer(38); };
    desk.do({ type: 'usage.check' });
    expect(asked).not.toHaveBeenCalled();
    await desk.check();
    desk.do({ type: 'usage.check' });
    desk.do({ type: 'usage.check' });
    await vi.waitFor(() => expect(view.usage).toMatchObject({ busy: false, failed: false, plan: 'Max' }));
    expect(asked).toHaveBeenCalledTimes(1);
    const quiet = vi.spyOn(console, 'error').mockImplementation(none);
    h.ask = async () => { throw new Error('unknown request'); };
    desk.do({ type: 'usage.check' });
    await vi.waitFor(() => expect(view.usage).toMatchObject({ busy: false, failed: true }));
    expect(view.usage.meters).toHaveLength(3);
    quiet.mockRestore();
    h.account = { in: false };
    await desk.check();
    expect(view.usage.meters).toHaveLength(0);
    desk.flush();
  });
});
