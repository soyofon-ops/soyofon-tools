import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Agenda } from '../src/main/secretary/agenda';
import { Crew } from '../src/main/secretary/crew';
import { newPlan, type Plan, type Run } from '../src/shared/schedule';
import { newBot, type Bot } from '../src/shared/secretary';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

describe('what is done by the clock', () => {
  let plans: Plan[]; let bots: Bot[]; let told: Run[]; let prompts: string[]; let end: (() => void) | null; let awake: boolean[]; let agenda: Agenda; let result: Partial<Run>;
  const plan = (p: Partial<Plan> = {}): Plan => ({ ...newPlan('p1', 'find', at(26, 22)), task: '看公告', draft: false, on: true, ...p });
  const make = (runs: Run[] = []) => new Agenda(runs, {
    plans: () => plans, mark: (id, patch) => { plans = plans.map((p) => (p.id === id ? { ...p, ...patch } : p)); }, bot: (id) => bots.find((b) => b.id === id),
    work: (_r, _b, prompt, signal, put) => { prompts.push(prompt); put({ state: 'working' }); return new Promise((ok) => { end = () => { put(result); ok(); }; signal.addEventListener('abort', () => { put({ state: 'stopped' }); ok(); }); }); },
    changed: () => {}, told: (r) => told.push(r), awake: (on) => awake.push(on),
  }, 0);
  beforeEach(() => { plans = [plan()]; bots = [{ ...newBot('find', []), name: '小研' }]; told = []; prompts = []; end = null; awake = []; result = { state: 'done', report: '報告', say: '好了' }; agenda = make(); vi.useFakeTimers({ toFake: ['Date'] }); });
  afterEach(() => { vi.useRealTimers(); });
  const tick = (t: number) => { vi.setSystemTime(t); agenda.tick(t); };

  it('starts once at its time and tells of it', async () => {
    tick(at(28, 8, 29)); expect(prompts).toEqual([]);
    tick(at(28, 8, 30)); tick(at(28, 8, 31)); expect(prompts).toEqual(['看公告']);
    end!(); await flush();
    expect(told.map((r) => [r.name, r.say, r.due])).toEqual([['小研', '好了', at(28, 8, 30)]]);
    expect(awake).toEqual([true, false]);
    expect(agenda.unseen).toBe(1);
    tick(at(28, 8, 40)); expect(prompts.length).toBe(1);
    tick(at(29, 8, 30)); expect(prompts[1]).toContain('<上次的報告>\n報告');
  });
  it('makes up for what was missed, once', () => { tick(at(30, 12)); tick(at(30, 13)); expect(prompts.length).toBe(1); });
  it('or leaves it and keeps a note', () => { plans = [plan({ catchUp: false })]; tick(at(30, 12)); expect(prompts).toEqual([]); expect(agenda.runs.map((r) => r.state)).toEqual(['missed']); expect(told).toEqual([]); });
  it('a few minutes late is not missed', () => { plans = [plan({ catchUp: false })]; tick(at(28, 8, 35)); expect(prompts.length).toBe(1); });
  it('waits a moment after waking up', () => { agenda.woke(at(28, 8, 31)); tick(at(28, 8, 30)); expect(prompts).toEqual([]); tick(at(28, 8, 31)); expect(prompts.length).toBe(1); });
  it('drafts and paused ones rest', () => { plans = [plan({ draft: true }), plan({ id: 'p2', on: false }), plan({ id: 'p3', task: ' ' })]; tick(at(28, 9)); expect(prompts).toEqual([]); });
  it('one time only turns itself off', () => { plans = [plan({ when: { ...plan().when, repeat: 'once', date: '2026-12-28' } })]; tick(at(28, 8, 30)); expect(prompts.length).toBe(1); expect(plans[0]!.on).toBe(false); });
  it('the next time waits for the one still at work', async () => {
    plans = [plan({ when: { ...plan().when, repeat: 'hours', every: 1 } })];
    tick(at(28, 9)); tick(at(28, 10)); expect(prompts.length).toBe(1);
    end!(); await flush(); tick(at(28, 10, 1)); expect(prompts.length).toBe(2);
  });
  it('quiet ones are told of only when they fail', async () => {
    plans = [plan({ tell: false })]; tick(at(28, 8, 30)); end!(); await flush(); expect(told).toEqual([]);
    result = { state: 'failed', why: '連不上網路' }; tick(at(29, 8, 30)); end!(); await flush(); expect(told.length).toBe(1);
  });
  it('lets go of what came up while she was put away', () => {
    plans = [plan(), plan({ id: 'p2', when: { ...plan().when, repeat: 'once', date: '2026-12-28' } }), plan({ id: 'p3', when: { ...plan().when, repeat: 'once', date: '2026-12-31' } })];
    vi.setSystemTime(at(30, 12)); agenda.skip(at(30, 12)); tick(at(30, 12, 1));
    expect(prompts).toEqual([]); expect(agenda.runs).toEqual([]);
    expect(plans.map((p) => p.on)).toEqual([true, false, true]);
    tick(at(31, 8, 30)); expect(prompts.length).toBe(2);
  });
  it('stopping is not told of', async () => { tick(at(28, 8, 30)); agenda.stop(agenda.runs[0]!.id); await flush(); expect(agenda.runs[0]!.state).toBe('stopped'); expect(told).toEqual([]); expect(agenda.unseen).toBe(0); });
  it('a helper that is gone or resting', async () => {
    bots[0]!.on = false; tick(at(28, 8, 30)); await flush(); bots = []; tick(at(29, 8, 30)); await flush();
    expect(told.map((r) => r.why)).toEqual(['小研休息中', '子機器人刪掉了']);
  });
  it('again, also when the plan is gone', async () => { tick(at(28, 8, 30)); end!(); await flush(); plans = []; agenda.again(agenda.runs[0]!.id); expect(prompts.length).toBe(2); end!(); await flush(); expect(told.length).toBe(2); });
});

describe('sharing out the helpers', () => {
  const later = () => { let done!: () => void; const p = new Promise<void>((r) => { done = r; }); return { p, done }; };
  it('some at once, and only one that changes a folder', async () => {
    const root = mkdtempSync(join(tmpdir(), 'crew-'));
    mkdirSync(join(root, 'in'));
    const crew = new Crew(2);
    const log: string[] = [];
    const send = (name: string, folder: string | null, writes: boolean, signal = new AbortController().signal) => { const l = later(); return { ...l, all: crew.send({ folders: folder ? [folder] : [], writes, signal, go: () => { log.push(name); return l.p; }, dropped: () => log.push(`-${name}`) }) }; };
    const a = send('a', root, true);
    const b = send('b', join(root, 'in'), true);
    const c = send('c', root, false);
    const stop = new AbortController();
    const d = send('d', null, false, stop.signal);
    expect(log).toEqual(['a', 'c']);
    stop.abort(); await d.all; expect(log).toEqual(['a', 'c', '-d']);
    c.done(); await c.all; expect(log.length).toBe(3);
    a.done(); await a.all; await flush(); expect(log.at(-1)).toBe('b');
    b.done(); await b.all;
  });
});
