import { net } from 'electron';
import { unzipSync } from 'fflate/browser';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { cleanFigureSettings, finder, namesOf, planFigure, usualSettings, type Figure, type FigureSettings } from '../../shared/figure';
import { writeJson } from '../store';

/** Files that could be a model, wherever they come from. */
export interface Source { title: string; names: string[]; read: (name: string) => Promise<Uint8Array> }

const USEFUL = /\.(json|moc3?|png|jpe?g|webp)$/i;
const MAX_FILE = 200 * 1024 * 1024;
const MAX_FILES = 3000;

export async function folderSource(root: string): Promise<Source> {
  const names: string[] = [];
  const walk = async (dir: string, depth: number): Promise<void> => {
    for (const e of await readdir(join(root, dir), { withFileTypes: true })) {
      const path = dir ? `${dir}/${e.name}` : e.name;
      if (e.isDirectory() && depth < 6 && !e.name.startsWith('.') && e.name !== 'node_modules') await walk(path, depth + 1);
      else if (e.isFile() && USEFUL.test(e.name) && !e.name.startsWith('._')) names.push(path);
      if (names.length > MAX_FILES) throw new Error('這個資料夾太大了，請直接選模型所在的資料夾。');
    }
  };
  await walk('', 0);
  return { title: basename(root), names, read: async (n) => { if ((await stat(join(root, n))).size > MAX_FILE) throw new Error('有檔案太大，沒辦法匯入。'); return readFile(join(root, n)); } };
}

/** Old zip programs write names in the system's own letters and do not say so. */
export function zipName(name: string): string {
  if (!/[\u0080-\u00ff]/.test(name) || /[^\u0000-\u00ff]/.test(name)) return name;
  const bytes = Uint8Array.from(name, (c) => c.charCodeAt(0));
  for (const kind of ['utf-8', 'gb18030', 'big5']) try { return new TextDecoder(kind, { fatal: true }).decode(bytes); } catch { /* another one then */ }
  return name;
}

export function zipSource(data: Uint8Array, title: string): Source {
  let total = 0;
  const files = new Map<string, Uint8Array>();
  let raw: Record<string, Uint8Array>;
  try {
    raw = unzipSync(data, { filter: (f) => {
      if (!USEFUL.test(f.name) || /(^|\/)(__MACOSX|\._)/.test(f.name)) return false;
      total += f.originalSize;
      if (f.originalSize > MAX_FILE || total > 3 * MAX_FILE) throw new Error('壓縮檔裡的檔案太大，沒辦法匯入。');
      return true;
    } });
  } catch (e) { throw e instanceof Error && e.message.startsWith('壓縮檔') ? e : new Error('這個壓縮檔打不開，可能沒下載完整。'); }
  for (const [name, bytes] of Object.entries(raw)) files.set(zipName(name), bytes);
  return { title, names: [...files.keys()], read: async (n) => files.get(n)! };
}

// ---- a shared Google Drive folder

export const driveId = (url: string): { kind: 'folder' | 'file'; id: string } | null => {
  let u: URL;
  try { u = new URL(url.trim()); } catch { return null; }
  if (u.protocol !== 'https:' || !['drive.google.com', 'docs.google.com'].includes(u.hostname)) return null;
  const folder = /\/folders\/([\w-]{10,100})/.exec(u.pathname)?.[1];
  if (folder) return { kind: 'folder', id: folder };
  const file = /\/file\/d\/([\w-]{10,100})/.exec(u.pathname)?.[1];
  if (file) return { kind: 'file', id: file };
  const id = u.searchParams.get('id');
  return id && /^[\w-]{10,100}$/.test(id) ? { kind: u.pathname.includes('older') ? 'folder' : 'file', id } : null;
};

const plain = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&(#x?[\da-f]+|amp|lt|gt|quot|apos);/gi, (_, e: string) => (
  e[0] === '#' ? String.fromCodePoint(e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]!)).trim();

/** Reads the plain list Google shows of a shared folder. */
export function readDriveList(html: string): { title: string; entries: { kind: 'folder' | 'file'; id: string; name: string }[] } {
  const entries: { kind: 'folder' | 'file'; id: string; name: string }[] = [];
  for (const m of html.matchAll(/<a\b[^>]*href="(https:\/\/drive\.google\.com\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const at = driveId(m[1]!.replaceAll('&amp;', '&'));
    const name = plain(/class="flip-entry-title"[^>]*>([\s\S]*?)<\/div>/.exec(m[2]!)?.[1] ?? m[2]!);
    if (at && name && !/[\\/]/.test(name)) entries.push({ ...at, name });
  }
  return { title: plain(/<title>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? ''), entries };
}

async function get(url: string): Promise<Response> {
  const r = await net.fetch(url, { signal: AbortSignal.timeout(120_000), credentials: 'omit' });
  if (!r.ok) throw new Error(r.status === 404 || r.status === 403 ? '這個連結打不開。要先把共用設定改成「知道連結的任何人」。' : `Google 雲端硬碟沒有回應（${r.status}），稍後再試。`);
  return r;
}

async function driveFile(id: string): Promise<Uint8Array> {
  const r = await get(`https://drive.google.com/uc?export=download&id=${id}`);
  const size = Number(r.headers.get('content-length') ?? 0);
  if (size > MAX_FILE) throw new Error('檔案太大，沒辦法匯入。');
  // above some size, or after many downloads, Google answers with a page instead of the file
  if (r.headers.get('content-type')?.startsWith('text/html')) throw new Error('Google 不讓程式直接下載這個檔案。請在瀏覽器按「全部下載」，再用 ZIP 匯入。');
  return new Uint8Array(await r.arrayBuffer());
}

export async function driveSource(url: string, tell: (s: string) => void): Promise<Source> {
  const at = driveId(url);
  if (!at) throw new Error('這不是 Google 雲端硬碟的連結。其他來源請先下載，再用資料夾或 ZIP 匯入。');
  if (at.kind === 'file') { tell('正在下載壓縮檔'); return zipSource(await driveFile(at.id), 'Live2D'); }
  const files = new Map<string, string>();
  let title = '';
  let folders = 0;
  const walk = async (id: string, dir: string, depth: number): Promise<void> => {
    if (++folders > 60) throw new Error('這個資料夾太大了，請貼模型所在那一層的連結。');
    const page = readDriveList(await (await get(`https://drive.google.com/embeddedfolderview?id=${id}`)).text());
    if (!dir) title = page.title;
    for (const e of page.entries) {
      const path = dir ? `${dir}/${e.name}` : e.name;
      if (e.kind === 'folder') { if (depth < 5) await walk(e.id, path, depth + 1); } else if (USEFUL.test(e.name)) files.set(path, e.id);
    }
  };
  tell('正在看資料夾裡有什麼');
  await walk(at.id, '', 0);
  let n = 0;
  return { title, names: [...files.keys()], read: (name) => { tell(`正在下載第 ${++n} 個檔案`); return driveFile(files.get(name)!); } };
}

// ---- the models on this computer

const GENERIC = /^(model|models|live2d|runtime|assets?|files?|data|新增資料夾|新建文件夹)$/i;
const json = (b: Uint8Array): unknown => JSON.parse(new TextDecoder().decode(b).replace(/^\uFEFF/, ''));

export async function bringIn(root: string, s: Source): Promise<Figure> {
  const depth = (p: string) => p.split('/').length;
  const main = s.names.filter((n) => /\.model3\.json$/i.test(n)).sort((a, b) => depth(a) - depth(b) || a.localeCompare(b))[0];
  if (!main) throw new Error(s.names.some((n) => /\.moc$|model\.json$/i.test(n)) ? '這是 Cubism 2 的舊版模型，目前只支援 Cubism 3 以上（有 .model3.json 的）。' : '沒有找到模型設定檔（.model3.json）。請選包含它的那一層資料夾。');
  let raw: unknown;
  try { raw = json(await s.read(main)); } catch (e) { throw e instanceof SyntaxError ? new Error('模型設定檔（.model3.json）內容壞了，讀不出來。') : e; }
  const base = main.split('/').slice(0, -1).join('/');
  const plan = planFigure(raw, finder(s.names, base));
  const id = `m-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  const dir = join(root, id);
  mkdirSync(dir, { recursive: true });
  try {
    for (const c of plan.copies) {
      const bytes = await s.read(c.from);
      if (c.to === 'model.moc3' && new TextDecoder('latin1').decode(bytes.subarray(0, 4)) !== 'MOC3') throw new Error('這個模型的 .moc3 有加密或損壞，沒辦法使用。');
      if (c.to === 'cdi3.json') try { plan.figure.names = namesOf(json(bytes)); } catch { /* only names */ }
      writeFileSync(join(dir, c.to), bytes);
    }
    const where = [s.title, ...base.split('/')].filter((x) => x && !GENERIC.test(x));
    const name = (where.pop() ?? basename(main).replace(/\.model3\.json$/i, '')).slice(0, 40);
    writeJson(join(dir, 'model3.json'), plan.model3);
    const figure: Figure = { id, name, ...plan.figure };
    writeJson(join(dir, 'figure.json'), figure);
    return figure;
  } catch (e) { rmSync(dir, { recursive: true, force: true }); throw e; }
}

const read = (p: string): unknown => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

export function all(root: string): Figure[] {
  let ids: string[] = [];
  try { ids = readdirSync(root); } catch { /* none yet */ }
  return ids.sort().flatMap((id) => { const f = read(join(root, id, 'figure.json')) as Figure | null; return f && f.id === id && Array.isArray(f.faces) && Array.isArray(f.actions) && Array.isArray(f.spots) ? [f] : []; });
}

export const lookOf = (root: string, f: Figure): FigureSettings => cleanFigureSettings(read(join(root, f.id, 'look.json')), f, usualSettings(f));
export const keepLook = (root: string, f: Figure, look: FigureSettings): void => writeJson(join(root, f.id, 'look.json'), look);
export const keepFigure = (root: string, f: Figure): void => writeJson(join(root, f.id, 'figure.json'), f);
export const remove = (root: string, id: string): void => { if (/^[a-z0-9-]{1,60}$/.test(id)) rmSync(join(root, id), { recursive: true, force: true }); };
