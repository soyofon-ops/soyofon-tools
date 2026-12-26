import { app } from 'electron';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { clean, type Saved } from '../shared/settings';

const file = () => join(app.getPath('userData'), 'settings.json');

export function load(): { saved: Saved; first: boolean } {
  let raw: unknown = null;
  try { raw = JSON.parse(readFileSync(file(), 'utf8')); } catch { /* none yet, or unreadable: start with the defaults */ }
  // the test version of stage 0 left a file without a clock in it
  return { saved: clean(raw), first: !raw || typeof raw !== 'object' || !('clock' in raw) };
}

/** Written beside the old file and swapped in, so a crash cannot leave half a file. */
export function writeJson(path: string, value: unknown): void {
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path + '.new', JSON.stringify(value, null, 2));
    renameSync(path + '.new', path);
  } catch (e) { console.error('not saved', path, e); }
}

let waiting: { timer: NodeJS.Timeout; saved: Saved } | null = null;

/** Sliders change many times a second; the file only needs the last value. */
export function save(s: Saved): void {
  if (waiting) clearTimeout(waiting.timer);
  waiting = { saved: s, timer: setTimeout(flush, 300) };
}

export function flush(): void {
  if (!waiting) return;
  clearTimeout(waiting.timer);
  const s = waiting.saved;
  waiting = null;
  writeJson(file(), s);
}
