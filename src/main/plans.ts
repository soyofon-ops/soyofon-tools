import { app } from 'electron';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanFile, isSkillId } from '../shared/rotation/file';
import { JOBS } from '../shared/rotation/jobs';
import type { RotationFile } from '../shared/rotation/types';
import { writeJson } from './store';

const path = () => join(app.getPath('userData'), 'rotations.json');
const pictureDir = (job: string) => join(app.getPath('userData'), 'pictures', job);

let file: RotationFile | null = null;
let timer: NodeJS.Timeout | null = null;

export function current(): RotationFile {
  if (file) return file;
  let raw: unknown = null;
  try { raw = JSON.parse(readFileSync(path(), 'utf8')); } catch (e) {
    // keep an unreadable file for the user instead of writing over it
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') try { writeFileSync(path() + '.broken', readFileSync(path())); } catch { /* nothing to keep */ }
  }
  file = cleanFile(raw);
  return file;
}

export function save(f: unknown): RotationFile {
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

const isSkill = isSkillId;
const isJob = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(JOBS, v);

export function pictures(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const job of Object.keys(JOBS)) {
    const mine: Record<string, string> = (out[job] = {});
    let names: string[] = [];
    try { names = readdirSync(pictureDir(job)); } catch { /* none imported yet */ }
    for (const n of names) {
      const id = n.replace(/\.webp$/, '');
      if (n.endsWith('.webp') && isSkill(id)) mine[id] = `data:image/webp;base64,${readFileSync(join(pictureDir(job), n)).toString('base64')}`;
    }
  }
  return out;
}

export function savePicture(job: unknown, skill: unknown, data: unknown): boolean {
  if (!isJob(job) || !isSkill(skill) || typeof data !== 'string' || data.length > 400_000) return false;
  const m = /^data:image\/webp;base64,([A-Za-z0-9+/=]+)$/.exec(data);
  if (!m) return false;
  mkdirSync(pictureDir(job), { recursive: true });
  writeFileSync(join(pictureDir(job), `${skill}.webp`), Buffer.from(m[1]!, 'base64'));
  return true;
}

export function clearPictures(job: unknown): void {
  if (isJob(job)) rmSync(pictureDir(job), { recursive: true, force: true });
}
