import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ home: '', picked: '', open: vi.fn(), error: vi.fn() }));
vi.mock('electron', () => ({ app: { getPath: (n: string) => (n === 'home' ? h.home : join(h.home, 'data')) }, dialog: { showOpenDialog: h.open, showErrorBox: h.error }, net: {}, powerMonitor: { on: () => {} }, powerSaveBlocker: {}, shell: {} }));
const { Desk } = await import('../src/main/secretary/desk');

it('lets a helper have the skills in .claude, but not .claude itself', async () => {
  h.home = mkdtempSync(join(tmpdir(), 'pick-'));
  mkdirSync(join(h.home, 'data', 'secretary'), { recursive: true });
  h.open.mockImplementation(async () => ({ filePaths: [h.picked] }));
  const no = () => {};
  const desk = new Desk({ desk: no, chat: no, cue: no, openChat: no, openPlans: no, runs: no, news: no, changed: no, fleet: no, window: () => null });
  const bot = () => desk.view().settings.bots[0]!;
  const pick = async (p: string) => { h.picked = p; desk.do({ type: 'bot.folder', id: bot().id }); await new Promise((r) => setTimeout(r, 0)); };

  await pick(join(h.home, '.claude'));
  expect(bot().folder).toBeNull();
  expect(h.error).toHaveBeenCalledOnce();

  const skills = join(h.home, '.claude', 'skills');
  await pick(skills);
  expect(bot()).toMatchObject({ folder: skills, mode: 'plan' });
  expect(h.error).toHaveBeenCalledOnce();
  // the Mac hides .claude otherwise
  expect(h.open.mock.lastCall![0].properties).toContain('showHiddenFiles');
});
