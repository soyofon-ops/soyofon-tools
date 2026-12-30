import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GREETINGS, PLAIN } from '../src/shared/greet';
import { DEFAULT_SETTINGS, STYLES } from '../src/shared/secretary';

const on = vi.hoisted(() => ({ dir: '', signedIn: true, run: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath: () => on.dir }, dialog: {}, net: {}, powerMonitor: { on: () => {} }, powerSaveBlocker: {}, shell: {} }));
vi.mock('../src/main/secretary/claude', () => ({ run: on.run, askUsage: vi.fn(), deskServer: vi.fn(), forget: vi.fn() }));
vi.mock('../src/main/secretary/cli', () => ({ findClaude: () => '/claude', account: async () => (on.signedIn ? { in: true, words: '' } : { in: false }) }));
const { Desk } = await import('../src/main/secretary/desk');

const nothing = () => {};
const make = (style?: string) => {
  mkdirSync(join(on.dir, 'secretary'), { recursive: true });
  // as an older version left them: no greetings in there
  const { greets: _, ...old } = DEFAULT_SETTINGS;
  if (style) writeFileSync(join(on.dir, 'secretary', 'settings.json'), JSON.stringify({ ...old, persona: { ...old.persona, style } }));
  return new Desk({ desk: nothing, chat: nothing, cue: nothing, openChat: nothing, openPlans: nothing, openBots: nothing, runs: nothing, news: nothing, changed: nothing, fleet: nothing, window: () => null });
};
const reply = (text: string) => ({ text, session: null, problem: null });
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => { vi.useFakeTimers(); on.dir = mkdtempSync(join(tmpdir(), 'greet-')); on.signedIn = true; on.run.mockReset().mockResolvedValue(reply('啊哈\n說吧\n上船')); });
afterEach(() => { vi.useRealTimers(); });

it('ready-made characters never ask Claude', async () => {
  const desk = make();
  desk.do({ type: 'persona', patch: { style: STYLES[2]!.text } });
  expect(GREETINGS['活潑']).toContain(desk.greet());
  await wait(60_000);
  expect(on.run).not.toHaveBeenCalled();
});

it('asks once after the typing is over, and keeps the lines for the next start', async () => {
  const desk = make();
  for (const style of ['海', '海盜', '海盜船長']) { desk.do({ type: 'persona', patch: { style } }); await wait(400); }
  expect(PLAIN).toContain(desk.greet());
  expect(on.run).not.toHaveBeenCalled();
  await wait(11_000);
  expect(on.run).toHaveBeenCalledTimes(1);
  expect(on.run.mock.calls[0]![0].prompt).toContain('海盜船長');
  expect(['啊哈', '說吧', '上船']).toContain(desk.greet());
  await wait(1000);
  const again = make();
  expect(['啊哈', '說吧', '上船']).toContain(again.greet());
  await wait(60_000);
  expect(on.run).toHaveBeenCalledTimes(1);
});

it('a character from before the update gets its lines at the first click', async () => {
  const desk = make('海盜');
  expect(PLAIN).toContain(desk.greet());
  await wait(100);
  expect(['啊哈', '說吧', '上船']).toContain(desk.greet());
});

it('does not ask at every click when it fails or nobody is signed in', async () => {
  const desk = make('海盜');
  on.run.mockResolvedValue(reply('抱歉'));
  for (let i = 0; i < 5; i++) { expect(PLAIN).toContain(desk.greet()); await wait(1000); }
  expect(on.run).toHaveBeenCalledTimes(1);
  await wait(10 * 60_000);
  on.signedIn = false;
  await (desk as unknown as { check: () => Promise<void> }).check();
  desk.greet();
  await wait(1000);
  expect(on.run).toHaveBeenCalledTimes(1);
});

it('lines that come too late, for a character that was changed meanwhile, are not used', async () => {
  const desk = make('海盜');
  let done!: (v: unknown) => void;
  on.run.mockReturnValueOnce(new Promise((ok) => { done = ok; })).mockResolvedValueOnce(reply('甲\n乙\n丙'));
  desk.greet();
  await wait(100);
  desk.do({ type: 'persona', patch: { style: '忍者' } });
  await wait(11_000);
  done(reply('啊哈\n說吧\n上船'));
  await wait(100);
  expect(desk.settings.greets).toBeNull();
  await wait(11_000);
  expect(desk.settings.greets).toEqual({ style: '忍者', lines: ['甲', '乙', '丙'] });
});
