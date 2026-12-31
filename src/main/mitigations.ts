import { app } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanFile } from '../shared/mitigation/file';
import type { MitigationFile } from '../shared/mitigation/types';
import { writeJson } from './store';

const path = () => join(app.getPath('userData'), 'mitigations.json');

let file: MitigationFile | null = null;
let timer: NodeJS.Timeout | null = null;

export function current(): MitigationFile {
  if (file) return file;
  let raw: unknown = null;
  try { raw = JSON.parse(readFileSync(path(), 'utf8')); } catch (e) {
    // keep an unreadable file for the user instead of writing over it
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') try { writeFileSync(path() + '.broken', readFileSync(path())); } catch { /* nothing to keep */ }
  }
  file = cleanFile(raw);
  return file;
}

export function save(f: unknown): MitigationFile {
  file = cleanFile(f);
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 400);
  return file;
}

export function flush(): void {
  if (!timer || !file) return;
  clearTimeout(timer);
  timer = null;
  writeJson(path(), file);
}
