import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join as joinPath, relative, resolve } from 'node:path';

/** Where a path really leads, also for a file that is not there yet. Null for a link that leads nowhere. */
function real(p: string): string | null {
  try { return realpathSync.native(p); } catch { /* not there */ }
  try { lstatSync(p); return null; } catch { /* no dead link either */ }
  const up = dirname(p);
  if (up === p) return p;
  const above = real(up);
  return above && joinPath(above, basename(p));
}
/** The way from the folder to the path, or null if that is outside. */
export function inside(folder: string, path: string): string | null {
  const home = real(folder);
  const there = real(resolve(folder, path));
  if (!home || !there) return null;
  const r = relative(home, there);
  return r === '' || (r !== '..' && !/^\.\.[\\/]/.test(r) && !isAbsolute(r)) ? r : null;
}
/** Which of the folders a path is in, and the way from there. What is not a whole path starts from the first one. */
export function among(folders: string[], path: string): { folder: string; way: string }[] {
  const whole = resolve(folders[0]!, path);
  return folders.flatMap((folder) => { const way = inside(folder, whole); return way === null ? [] : [{ folder, way }]; });
}
export const within = (folder: string, path: string): boolean => inside(folder, path) !== null;
