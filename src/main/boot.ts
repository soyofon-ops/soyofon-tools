import { app } from 'electron';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { choose, compare, isVersion, readStarts, SHELL, type Starts } from '../shared/update';

/*
 * Starts the newest version there is: the one the program came with, or one that an update put beside the settings.
 * An update that does not come up is left out from then on, so a bad one can never lock anybody out.
 * This file is only renewed with the whole program. Keep it small.
 */
declare global {
  /** What the started version gets from here. */
  var deskShell: { shell: number; /** package.json of the program itself: its packages with compiled parts are found from there. */ base: string; versions: string; /** Versions that did not come up. */ bad: () => string[]; settled: () => void; forgive: (version: string) => void } | undefined;
}

const own = join(import.meta.dirname, '../..');
const start = (root: string): Promise<unknown> => import(/* @vite-ignore */ pathToFileURL(join(root, 'out/main/index.js')).href);

app.setPath('userData', join(app.getPath('appData'), 'desktop-tools'));
if (!own.includes('.asar')) await start(own);
// a second start only tells the first one, which the program itself does
else if (!app.requestSingleInstanceLock()) app.quit();
else {
  const versions = join(app.getPath('userData'), 'versions');
  const memory = join(versions, 'starts.json');
  const json = (p: string): Record<string, unknown> | null => { try { return JSON.parse(readFileSync(p, 'utf8')) as Record<string, unknown>; } catch { return null; } };
  const keep = (s: Starts) => { try { mkdirSync(versions, { recursive: true }); writeFileSync(memory, JSON.stringify(s)); } catch (e) { console.error(e); } };
  const folders = (): string[] => { try { return readdirSync(versions, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return []; } };

  const mine = json(join(own, 'package.json'))?.['version'] as string;
  const there = folders().filter(isVersion).flatMap((v) => {
    const p = json(join(versions, v, 'package.json'));
    const needs = p?.['needs'] as { shell?: number; electron?: number } | undefined;
    return p?.['version'] === v && typeof needs?.shell === 'number' && typeof needs.electron === 'number' ? [{ version: v, shell: needs.shell, electron: needs.electron }] : [];
  });
  const pick = choose(mine, there, readStarts(json(memory)), SHELL, Number(process.versions.electron.split('.')[0]));
  let { starts } = pick;
  const { version } = pick;
  if (version || starts.bad.length) keep(starts);

  const giveUp = (why: unknown) => {
    console.error('update does not start', version, why);
    keep({ trying: null, bad: [...starts.bad, version!] });
    app.relaunch();
    app.exit(1);
  };
  const patience = version ? setTimeout(() => giveUp('took too long'), 40_000) : null;
  globalThis.deskShell = {
    shell: SHELL, base: join(own, 'package.json'), versions, bad: () => starts.bad,
    settled: () => {
      if (patience) clearTimeout(patience);
      if (starts.trying) { starts = { ...starts, trying: null }; keep(starts); }
      // the one before stays, to go back to
      const now = version ?? mine;
      const before = there.map((x) => x.version).filter((v) => compare(v, now) < 0 && compare(v, mine) > 0).sort(compare).at(-1);
      for (const f of folders()) if (f.endsWith('.new') || (isVersion(f) && compare(f, now) < 0 && f !== before)) try { rmSync(join(versions, f), { recursive: true, force: true }); } catch { /* next time */ }
    },
    forgive: (v) => { starts = { ...starts, bad: starts.bad.filter((x) => x !== v) }; keep(starts); },
  };
  if (!version) await start(own);
  else try { await start(join(versions, version)); } catch (e) { giveUp(e); }
}
