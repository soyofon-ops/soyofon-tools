import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Handed, Job, Outcome } from '../src/main/secretary/claude';
import type { Chat } from '../src/shared/secretary';

const h = vi.hoisted(() => ({ root: '', run: null as unknown as (j: unknown) => Promise<unknown> }));
vi.mock('electron', () => ({ app: { getPath: () => h.root }, net: { isOnline: () => true }, powerMonitor: { on: () => {} }, powerSaveBlocker: { start: () => 1, stop: () => {} }, dialog: {}, shell: {} }));
vi.mock('../src/main/secretary/claude', () => ({ deskServer: (_: unknown, does: unknown) => does, forget: async () => {}, run: (j: unknown) => h.run(j) }));
vi.mock('../src/main/secretary/cli', () => ({ findClaude: async () => '/claude', account: async () => ({ state: 'ready', account: 'x' }) }));

const said = (text: string): Outcome => ({ text, session: null, problem: null });
const until = async <T>(f: () => T | null | undefined | false): Promise<T> => { for (let i = 0; i < 400; i++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 5)); } throw new Error('never came'); };

async function desk(bots: { id: string; name: string; mode: string }[]) {
  h.root = mkdtempSync(join(tmpdir(), 'permit-'));
  mkdirSync(join(h.root, 'secretary'));
  mkdirSync(join(h.root, 'work'));
  writeFileSync(join(h.root, 'secretary/settings.json'), JSON.stringify({ bots: bots.map((b) => ({ ...b, folder: join(h.root, 'work'), on: true })) }));
  const { Desk } = await import('../src/main/secretary/desk');
  const none = () => {};
  return new Desk({ desk: none, chat: none, cue: none, openChat: none, openPlans: none, openBots: none, runs: none, news: none, changed: none, fleet: none, window: () => null });
}
/** She hands out one work each; every helper takes the given steps and reports what came back. */
const work = (names: string[], steps: { kind: 'run' | 'edit'; tool: string; input: Record<string, unknown> }[], atOnce = false) => {
  h.run = async (j) => {
    const job = j as Job;
    if (!job.folder) return said(await (job.servers!['desk'] as unknown as { assign: (x: Handed[]) => Promise<string> }).assign(names.map((bot) => ({ bot, task: 't' }))));
    const ask = (s: (typeof steps)[number]) => job.onAllow!(s, job.signal);
    const got = atOnce ? await Promise.all(steps.map(ask)) : await steps.reduce(async (all, s) => [...await all, await ask(s)], Promise.resolve([] as (true | string)[]));
    return said(got.map((x) => (x === true ? '做了' : x)).join('；'));
  };
};
const push = { kind: 'run' as const, tool: 'Bash', input: { command: 'git push' } };
const edit = { kind: 'edit' as const, tool: 'Edit', input: { file_path: 'a.txt', old_string: 'a', new_string: 'b' } };
const asked = (c: Chat) => c.messages.flatMap((m) => m.parts.flatMap((p) => (p.type === 'ask' ? p.asks : [])));

describe('a step that needs a yes', () => {
  it('waits for it, word for word, and tells what was answered', async () => {
    const d = await desk([{ id: 'a', name: '小程', mode: 'manual' }]);
    work(['小程'], [push, push, push, push]);
    d.do({ type: 'say', text: 'go' });
    for (const [answer, count] of [['執行', 1], ['不要執行', 2], ['改推 dev', 3], ['執行', 4]] as const) {
      const a = await until(() => asked(d.chat()).length === count && d.ask);
      expect(a.questions[0]).toMatchObject({ question: '小程要在 work 執行這個指令，可以嗎？', code: 'git push' });
      d.do({ type: 'answer', id: a.id, answers: [answer] });
    }
    await until(() => !d.chat().busy);
    expect(asked(d.chat()).map((a) => a.answer)).toEqual(['執行', '不要執行', '改推 dev', '執行']);
    expect(JSON.stringify(d.chat().messages)).toMatch(/做了；使用者不同意[^；]*；還沒有做。使用者說：「改推 dev」[^；]*；做了/);
  });
  it('is asked once for the whole work, but changes and commands apart', async () => {
    const d = await desk([{ id: 'a', name: '小程', mode: 'manual' }]);
    work(['小程'], [push, push, edit, push], true);
    d.do({ type: 'say', text: 'go' });
    const first = await until(() => d.ask);
    d.do({ type: 'answer', id: first.id, answers: ['這件工作都可以執行'] });
    const second = await until(() => d.ask && d.ask.id !== first.id && d.ask);
    expect(second.questions[0]!.header).toBe('修改檔案');
    d.do({ type: 'answer', id: second.id, answers: ['可以改'] });
    await until(() => !d.chat().busy);
    expect(asked(d.chat())).toHaveLength(2);
    expect(JSON.stringify(d.chat().messages)).toContain('做了；做了；做了；做了');
  });
  it('comes one after the other from two helpers, and none is lost', async () => {
    const d = await desk([{ id: 'a', name: '小程', mode: 'plan' }, { id: 'b', name: '小測', mode: 'plan' }]);
    work(['小程', '小測'], [push]);
    d.do({ type: 'say', text: 'go' });
    const first = await until(() => d.ask);
    await new Promise((r) => setTimeout(r, 30));
    expect(d.ask!.id).toBe(first.id);
    expect(asked(d.chat())).toHaveLength(1);
    d.do({ type: 'answer', id: first.id, answers: ['這件工作都可以執行'] });
    const second = await until(() => d.ask && d.ask.id !== first.id && d.ask);
    expect(second.questions[0]!.question).not.toBe(first.questions[0]!.question);
    d.do({ type: 'stop' });
    await until(() => !d.chat().busy);
    expect(d.ask).toBeNull();
  });
  it('goes on with the folders that are there, and says which one is not', async () => {
    const d = await desk([{ id: 'a', name: '小程', mode: 'edits' }]);
    const [work, more, gone] = ['work', 'more', 'gone'].map((n) => join(h.root, n));
    mkdirSync(more!);
    d.settings = { ...d.settings, bots: d.settings.bots.map((b) => ({ ...b, more: [more!, gone!] })) };
    const got: Job[] = [];
    h.run = async (j) => {
      const job = j as Job;
      if (job.folder) { got.push(job); return said('好'); }
      return said(await (job.servers!['desk'] as unknown as { assign: (x: Handed[]) => Promise<string> }).assign([{ bot: '小程', task: 't' }]));
    };
    d.do({ type: 'say', text: 'go' });
    await until(() => got.length && !d.chat().busy);
    expect(got[0]).toMatchObject({ cwd: work, folder: { mode: 'edits', more: [more] } });
    expect(got[0]!.system).toContain(`現在找不到，可能搬走了或磁碟沒接上，不要碰：${gone}`);
  });
});
