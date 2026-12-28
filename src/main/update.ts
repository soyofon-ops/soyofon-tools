import { app, dialog, Notification } from 'electron';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { bring } from './github';
import { strFromU8, unzipSync } from 'fflate/browser';
import { compare, isUpdateName, KEY, MANIFEST, readManifest, SIGNATURE, type Manifest, type UpdateView, runsOn } from '../shared/update';

const MOST = 400 * 1024 * 1024;
const publicKey = createPublicKey({ key: Buffer.from(KEY, 'base64'), format: 'der', type: 'spki' });

export interface Pack { manifest: Manifest; signed: boolean }
/** What an update file says about itself, without unpacking the rest. */
export function peek(zip: Uint8Array, key = publicKey): Pack | null {
  try {
    const head = unzipSync(zip, { filter: (f) => (f.name === MANIFEST || f.name === SIGNATURE) && f.originalSize < 1_000_000 });
    const text = head[MANIFEST];
    const manifest = text && readManifest(strFromU8(text));
    if (!manifest) return null;
    const sign = head[SIGNATURE];
    return { manifest, signed: !!sign && verify(null, text, key, Buffer.from(strFromU8(sign), 'base64')) };
  } catch { return null; }
}

/** The files of an update, each checked against the manifest. */
export function unpack(zip: Uint8Array, m: Manifest): Record<string, Uint8Array> {
  let size = 0;
  const all = unzipSync(zip, { filter: (f) => { if (!m.files[f.name]) return false; size += f.originalSize; if (size > MOST) throw new Error('too large'); return true; } });
  for (const [p, hash] of Object.entries(m.files)) if (!all[p] || createHash('sha256').update(all[p]).digest('hex') !== hash) throw new Error(`broken: ${p}`);
  return all;
}

/** Written beside and swapped in, so that a half one is never started. */
export function place(versions: string, m: Manifest, files: Record<string, Uint8Array>): void {
  const to = join(versions, m.version);
  rmSync(to + '.new', { recursive: true, force: true });
  for (const [p, data] of Object.entries(files)) { const f = join(to + '.new', p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data); }
  rmSync(to, { recursive: true, force: true });
  renameSync(to + '.new', to);
}

/** `own`: only this program writes there, and only what came from the repository. */
interface Options { version: string; own: string; folders: () => string[]; changed: () => void; open: () => void }

/** Looks for newer versions in a few folders on this computer, and swaps one in when the user says so. */
export class Updates {
  view: UpdateView;
  private readonly o: Options;
  private path: string | null = null;
  /** Files that were read already, by name, size and time. */
  private readonly seen = new Map<string, Pack | null>();
  private told = '';
  private running: Promise<void> | null = null;

  constructor(o: Options) {
    this.o = o;
    const to = process.argv.find((a) => a.startsWith('--updated='))?.slice(10);
    const back = !!to && to !== o.version && !!globalThis.deskShell?.bad().includes(to);
    this.view = { found: null, busy: null, online: { state: 'unknown', at: null }, problem: back ? `${to} 在這台電腦上開不起來，已經退回 ${o.version}，設定都還在。` : null, fresh: to === o.version };
  }
  private set(p: Partial<UpdateView>): void { this.view = { ...this.view, ...p }; this.o.changed(); }

  watch(): void {
    if (!globalThis.deskShell) return;
    setTimeout(() => void this.look().then(() => this.online(false)), 4000);
    setInterval(() => { if (!this.view.busy) void this.look(); }, 60_000);
    setInterval(() => { if (!this.view.busy) void this.online(false); }, 60 * 60_000);
  }

  private going: Promise<void> | null = null;
  /** Asks GitHub. By itself it never opens a window; when the user asks and is not signed in, Git's own sign-in comes up. */
  private online(ask: boolean): Promise<void> {
    return (this.going ??= bring(this.o.own, ask).catch((e: unknown) => { console.error(e); return 'disk' as const; }).then(async (state) => { this.going = null; this.set({ online: { state, at: Date.now() } }); await this.running; await this.look(); }));
  }
  async ask(): Promise<void> {
    if (this.view.busy) return;
    this.set({ busy: 'looking', problem: null });
    // one that is under way does not ask to sign in, so that comes after it
    await this.going;
    await this.online(true);
    this.set({ busy: null });
  }

  private look(): Promise<void> {
    return (this.running ??= this.search().catch((e: unknown) => { console.error(e); }).finally(() => { this.running = null; }));
  }
  private async search(): Promise<void> {
    let best: { path: string; manifest: Manifest } | null = null;
    for (const folder of [this.o.own, ...this.o.folders()]) {
      const names = await readdir(folder).catch(() => [] as string[]);
      for (const name of names.filter(isUpdateName)) {
        const path = join(folder, name);
        const s = await stat(path).catch(() => null);
        if (!s?.isFile() || s.size > MOST) continue;
        const id = `${path}|${s.size}|${s.mtimeMs}`;
        // one that is still being written cannot be read yet, and will have another size then
        if (!this.seen.has(id)) this.seen.set(id, await readFile(path).then((d) => peek(d), () => null));
        const p = this.seen.get(id);
        // anybody could put a file into the other folders, so from there only signed ones are offered
        if (p && (p.signed || folder === this.o.own) && !globalThis.deskShell?.bad().includes(p.manifest.version) && compare(p.manifest.version, this.o.version) > 0 && (!best || compare(p.manifest.version, best.manifest.version) > 0)) best = { path, manifest: p.manifest };
      }
    }
    this.path = best?.path ?? null;
    const found = best && { version: best.manifest.version, notes: best.manifest.notes, whole: !this.fits(best.manifest) };
    if (found?.version !== this.view.found?.version) this.set({ found });
    if (found && this.told !== found.version && Notification.isSupported()) {
      this.told = found.version;
      const n = new Notification({ title: `桌面小工具有新版 ${found.version}`, body: '按這裡看改了什麼，更新只要幾秒。', silent: true });
      n.on('click', this.o.open);
      n.show();
    }
  }
  private fits(m: Manifest): boolean { return m.shell <= (globalThis.deskShell?.shell ?? 0) && runsOn(m.electron, Number(process.versions.electron.split('.')[0])); }

  async pick(): Promise<void> {
    const r = await dialog.showOpenDialog({ title: '選更新檔', properties: ['openFile'], filters: [{ name: '更新檔', extensions: ['zip'] }] });
    if (r.filePaths[0]) await this.install(r.filePaths[0]);
  }

  async install(path = this.path): Promise<void> {
    if (!path || this.view.busy === 'installing') return;
    const shell = globalThis.deskShell;
    this.set({ busy: 'installing', problem: null });
    try {
      const zip = await readFile(path);
      const p = peek(zip);
      const problem = !p ? '這不是桌面小工具的更新檔。檔名應該是 DesktopTools-update.zip。' : !shell ? '開發中的程式不能這樣更新。'
        : compare(p.manifest.version, this.o.version) <= 0 ? `這個檔案是 ${p.manifest.version}，沒有比現在的 ${this.o.version} 新。` : !this.fits(p.manifest) ? `${p.manifest.version} 改到了程式的底層，這次要下載整個程式（DesktopTools-windows.zip）。` : null;
      if (!p || !shell || problem) { this.set({ busy: null, problem }); return; }
      if (!p.signed && dirname(path) !== this.o.own) {
        const { response } = await dialog.showMessageBox({ type: 'warning', title: '更新', message: '沒辦法確認這個更新檔是誰做的', detail: '它沒有正確的簽章。更新檔可以在你的電腦上執行任何動作，確定來源可靠才繼續。', buttons: ['取消', '仍然更新'], defaultId: 0, cancelId: 0 });
        if (response !== 1) { this.set({ busy: null }); return; }
      }
      place(shell.versions, p.manifest, unpack(zip, p.manifest));
      shell.forgive(p.manifest.version);
      app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== '--quiet' && !a.startsWith('--updated=')), `--updated=${p.manifest.version}`] });
      app.quit();
    } catch (e) {
      console.error(e);
      this.set({ busy: null, problem: '更新檔不完整，或寫不進去。重新下載一次再試。現在的版本不受影響。' });
    }
  }
}
