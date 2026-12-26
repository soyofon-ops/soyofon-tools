import { app, dialog, net, shell, type BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, isAbsolute } from 'node:path';
import { cleanFigureSettings, usualSettings, type Figure, type FigureSettings } from '../../shared/figure';
import {
  botPrompt, cleanBot, cleanMessages, cleanPersona, cleanQuestions, cleanSettings, compose, doing, explain, MAX_BOTS, MODELS, newBot, readMood, ready, secretaryPrompt, withHistory,
  type Answered, type Ask, type Bot, type Chat, type Cue, type Desk as DeskView, type DeskCommand, type Link, type Message, type Settings, type Work,
} from '../../shared/secretary';
import { writeJson } from '../store';
import { assignServer, run, within, type Handed } from './claude';
import { account, findClaude } from './cli';
import * as figures from './figures';

/** Live2D's own part of the drawing. Its licence does not let others pass it on, so each user fetches it from Live2D. */
const CORE_URL = 'https://cubism.live2d.com/sdk-web/cubismcore/live2dcubismcore.min.js';
const AT_ONCE = 4;
const REPORT = 20_000;

interface Out {
  desk: (d: DeskView) => void;
  chat: (c: Chat) => void;
  cue: (c: Cue) => void;
  openChat: () => void;
  changed: () => void;
  window: () => BrowserWindow | null;
}

const readJson = (p: string): unknown => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };

/** The secretary: who she is, what she wears, what was said, and the helpers she sends out. */
export class Desk {
  settings: Settings;
  private link: Link = { state: 'unknown' };
  private claude: string | null = null;
  private figures: Figure[];
  private look: FigureSettings | null = null;
  private loading: string | null = null;
  private problem: string | null = null;
  private messages: Message[];
  private session: string | null;
  private busy: AbortController | null = null;
  private asking: { ask: Ask; done: (answers: string[] | null) => void } | null = null;
  private readonly jobs = new Map<string, AbortController>();
  private readonly root = join(app.getPath('userData'), 'secretary');
  private readonly figureRoot = join(this.root, 'figures');
  readonly core = join(this.root, 'live2dcubismcore.min.js');
  private readonly room = join(this.root, 'desk');
  private readonly out: Out;
  private saver: NodeJS.Timeout | null = null;
  private teller: NodeJS.Timeout | null = null;

  constructor(out: Out) {
    this.out = out;
    this.settings = cleanSettings(this.keepBroken('settings.json'));
    const chat = this.keepBroken('chat.json') as { messages?: unknown; session?: unknown } | null;
    this.messages = cleanMessages(chat?.messages);
    this.session = typeof chat?.session === 'string' ? chat.session : null;
    this.figures = figures.all(this.figureRoot);
    if (!this.figures.some((f) => f.id === this.settings.figure)) this.settings.figure = this.figures[0]?.id ?? null;
    this.wear();
  }

  /** An unreadable file is set aside instead of written over. */
  private keepBroken(name: string): unknown {
    const p = join(this.root, name);
    const v = readJson(p);
    if (v === null && existsSync(p)) try { renameSync(p, p + '.broken'); } catch { /* nothing to keep */ }
    return v;
  }

  // ---- what the windows see

  view(): DeskView { return { settings: this.settings, link: this.link, figures: this.figures, look: this.look, core: existsSync(this.core), loading: this.loading, problem: this.problem }; }
  chat(): Chat { return { messages: this.messages, busy: !!this.busy, ask: this.asking?.ask ?? null }; }
  get ask(): Ask | null { return this.asking?.ask ?? null; }
  get working(): boolean { return !!this.busy; }

  private tell(): void { this.save(); this.out.desk(this.view()); this.out.changed(); }
  /** Text arrives many times a second; the windows get it at a pace they can draw. */
  private tellChat(now = false): void {
    if (now) { if (this.teller) clearTimeout(this.teller); this.teller = null; this.save(); this.out.chat(this.chat()); return; }
    this.teller ??= setTimeout(() => this.tellChat(true), 60);
  }

  private save(): void { this.saver ??= setTimeout(() => this.flush(), 500); }
  flush(): void {
    if (!this.saver) return;
    clearTimeout(this.saver);
    this.saver = null;
    writeJson(join(this.root, 'settings.json'), this.settings);
    writeJson(join(this.root, 'chat.json'), { session: this.session, messages: this.messages.slice(-200) });
    const f = this.figure();
    if (f && this.look) figures.keepLook(this.figureRoot, f, this.look);
  }

  private figure(): Figure | undefined { return this.figures.find((f) => f.id === this.settings.figure); }
  private wear(): void { const f = this.figure(); this.look = f ? figures.lookOf(this.figureRoot, f) : null; }

  /** The file behind an address of the drawing windows, or null when it is none of theirs. */
  file(id: string, name: string): string | null {
    if (id === 'core' && name === 'core.js') return this.core;
    return this.figures.some((f) => f.id === id) && /^[a-z0-9]+(\.[a-z0-9]+)+$/.test(name) ? join(this.figureRoot, id, name) : null;
  }

  // ---- commands

  do(c: DeskCommand): void {
    switch (c.type) {
      case 'persona': this.settings = { ...this.settings, persona: cleanPersona({ ...this.settings.persona, ...c.patch }, this.settings.persona) }; this.tell(); break;
      case 'set': this.set(c.patch); break;
      case 'bot.add': if (this.settings.bots.length < MAX_BOTS) { this.bots([...this.settings.bots, newBot(randomUUID().slice(0, 8), this.settings.bots.map((b) => b.name))]); } break;
      case 'bot.set': this.bots(this.settings.bots.map((b) => (b.id === c.id ? cleanBot({ ...b, ...c.patch, folder: b.folder }, b) : b))); break;
      case 'bot.remove': this.bots(this.settings.bots.filter((b) => b.id !== c.id)); break;
      case 'bot.folder': if (c.clear) this.giveFolder(c.id, null); else void this.pickFolder('選這個子機器人的工作目錄').then((p) => { if (p) this.giveFolder(c.id, p); }); break;
      case 'look': { const f = this.figure(); if (f && this.look) { this.look = cleanFigureSettings({ ...this.look, ...c.patch }, f, this.look); this.tell(); } break; }
      case 'look.reset': { const f = this.figure(); if (f) { this.look = usualSettings(f); this.tell(); } break; }
      case 'shape': this.shape(c); break;
      case 'figure.folder': void this.pickFolder('選 Live2D 模型的資料夾').then((p) => { if (p) void this.bring('正在匯入模型', () => figures.folderSource(p)); }); break;
      case 'figure.zip': void this.pickFile('選 Live2D 模型的 ZIP', [{ name: 'ZIP', extensions: ['zip'] }]).then((p) => { if (p) void this.bring('正在匯入模型', async () => { if (statSync(p).size > 600 * 1024 * 1024) throw new Error('壓縮檔太大，沒辦法匯入。'); return figures.zipSource(readFileSync(p), basename(p).replace(/\.zip$/i, '')); }); }); break;
      case 'figure.link': if (typeof c.url === 'string') void this.bring('正在打開連結', () => figures.driveSource(c.url, (s) => this.load(s))); break;
      case 'figure.remove': this.dropFigure(c.id); break;
      case 'core.fetch': void this.fetchCore(); break;
      case 'core.pick': void this.pickFile('選 live2dcubismcore.min.js', [{ name: 'Cubism Core', extensions: ['js'] }]).then((p) => { if (p) this.takeCore(readFileSync(p, 'utf8')); }); break;
      case 'link.check': void this.check(); break;
      case 'link.login': void this.login(); break;
      case 'link.pick': void this.pickFile('選 Claude Code 的執行檔', process.platform === 'win32' ? [{ name: 'claude', extensions: ['exe'] }] : []).then((p) => { if (p) { this.settings = { ...this.settings, claude: p }; void this.check(); } }); break;
      case 'answer': if (this.asking && c.id === this.asking.ask.id && Array.isArray(c.answers) && c.answers.length === this.asking.ask.questions.length && c.answers.every((a) => typeof a === 'string' && a.trim())) this.asking.done(c.answers.map((a) => a.trim().slice(0, 5000))); break;
      case 'say': void this.say(c.text); break;
      case 'stop': this.busy?.abort(); break;
      case 'stop.work': this.jobs.get(c.id)?.abort(); break;
      case 'fresh': if (!this.busy) { this.messages = []; this.session = null; this.out.cue({ type: 'clear' }); this.tellChat(true); } break;
      case 'chat.open': this.out.openChat(); break;
      // links in answers come from the web: only ordinary pages, only in the browser
      case 'web': try { const u = new URL(c.url); if (u.protocol === 'https:' || u.protocol === 'http:') void shell.openExternal(u.href); } catch { /* not an address */ } break;
    }
  }

  /** Another folder starts with reading only: leave to change files was given for the one before. */
  private giveFolder(id: string, folder: string | null): void {
    const home = app.getPath('home');
    if (folder && [home, join(home, '.claude'), join(home, '.ssh'), app.getPath('userData')].some((p) => { const r = relative(folder, p); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); })) {
      dialog.showErrorBox('這個範圍太大了', '裡面有你的登入資料和其他程式的設定。請選裡面其中一個資料夾，例如某個專案。');
      return;
    }
    this.bots(this.settings.bots.map((b) => (b.id === id && b.folder !== folder ? { ...b, folder, write: false } : b)));
  }

  private bots(bots: Bot[]): void { this.settings = { ...this.settings, bots }; this.tell(); }

  private set(p: Partial<Pick<Settings, 'model' | 'web' | 'figure'>>): void {
    const s = { ...this.settings };
    if (p.model && MODELS.includes(p.model)) s.model = p.model;
    if (typeof p.web === 'boolean') s.web = p.web;
    const other = p.figure !== undefined && p.figure !== s.figure && this.figures.some((f) => f.id === p.figure);
    if (other) { this.saver ??= setTimeout(() => this.flush(), 500); this.flush(); s.figure = p.figure!; }
    this.settings = s;
    if (other) this.wear();
    this.tell();
  }

  // ---- the model

  private async pickFolder(title: string): Promise<string | null> {
    const w = this.out.window();
    const o: Electron.OpenDialogOptions = { title, properties: ['openDirectory'] };
    return (await (w ? dialog.showOpenDialog(w, o) : dialog.showOpenDialog(o))).filePaths[0] ?? null;
  }
  private async pickFile(title: string, filters: Electron.FileFilter[]): Promise<string | null> {
    const w = this.out.window();
    const o: Electron.OpenDialogOptions = { title, filters, properties: ['openFile'] };
    return (await (w ? dialog.showOpenDialog(w, o) : dialog.showOpenDialog(o))).filePaths[0] ?? null;
  }

  private load(s: string | null): void { this.loading = s; this.out.desk(this.view()); }

  async bring(first: string, open: () => Promise<figures.Source>): Promise<void> {
    if (this.loading) return;
    this.problem = null;
    this.load(first);
    try {
      const f = await figures.bringIn(this.figureRoot, await open());
      if (this.saver) this.flush();
      this.figures = [...this.figures, f];
      this.settings = { ...this.settings, figure: f.id };
      this.wear();
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      // our own messages are in Chinese; anything else is from the system
      this.problem = /[\u4e00-\u9fff]/.test(m) ? m : '匯入到一半失敗了，檢查網路和磁碟空間後再試一次。';
      console.error(e);
    }
    this.loading = null;
    this.tell();
  }

  /** The drawing window measured the model. Kept with it, so that the next start has the right window at once. */
  private shape(c: { id: string; width: number; height: number }): void {
    const f = this.figures.find((x) => x.id === c.id);
    if (!f || ![c.width, c.height].every((v) => Number.isFinite(v) && v > 0)) return;
    if (f.shape && Math.abs(f.shape.width / c.width - 1) < 0.005 && Math.abs(f.shape.height / c.height - 1) < 0.005) return;
    const next = { ...f, shape: { width: c.width, height: c.height } };
    this.figures = this.figures.map((x) => (x.id === f.id ? next : x));
    figures.keepFigure(this.figureRoot, next);
    this.tell();
  }

  private dropFigure(id: string): void {
    if (!this.figures.some((f) => f.id === id)) return;
    if (this.saver) this.flush();
    figures.remove(this.figureRoot, id);
    this.figures = this.figures.filter((f) => f.id !== id);
    if (this.settings.figure === id) { this.settings = { ...this.settings, figure: this.figures[0]?.id ?? null }; this.wear(); }
    this.tell();
  }

  private takeCore(code: string): boolean {
    const good = code.length < 5_000_000 && code.includes('Live2D Cubism Core') && code.includes('Live2DCubismCore');
    if (good) { mkdirSync(this.root, { recursive: true }); writeFileSync(this.core, code); }
    this.problem = good ? null : '這不是 Live2D 的 Cubism Core，檔名應該是 live2dcubismcore.min.js。';
    this.tell();
    return good;
  }

  private async fetchCore(): Promise<void> {
    if (this.loading) return;
    this.problem = null;
    this.load('正在從 Live2D 下載 Cubism Core');
    try {
      const r = await net.fetch(CORE_URL, { signal: AbortSignal.timeout(60_000), credentials: 'omit' });
      const code = r.ok ? await r.text() : '';
      this.loading = null;
      if (!r.ok) throw new Error(String(r.status));
      this.takeCore(code);
    } catch (e) {
      console.error(e);
      this.loading = null;
      this.problem = '從 Live2D 下載失敗。檢查網路後再試，或自己下載後選檔案。';
      this.tell();
    }
  }

  // ---- the connection

  private checking = 0;
  async check(): Promise<void> {
    const turn = ++this.checking;
    this.link = { state: 'checking' };
    this.out.desk(this.view());
    this.claude = findClaude(this.settings.claude, app.getPath('home'));
    let link: Link = { state: 'missing' };
    if (this.claude) {
      const a = await account(this.claude);
      link = a.in === true ? { state: 'ready', account: a.words } : a.in === false ? { state: 'signedout' } : { state: 'problem', note: a.note };
    }
    if (turn !== this.checking) return;
    this.link = link;
    this.tell();
  }

  /** Opens Claude Code's own sign-in in a terminal window. Nothing of it passes through this program. */
  private async login(): Promise<void> {
    const claude = findClaude(this.settings.claude, app.getPath('home'));
    if (!claude) { await this.check(); return; }
    mkdirSync(this.root, { recursive: true });
    if (process.platform === 'win32') {
      const f = join(this.root, 'login.cmd');
      writeFileSync(f, ['@echo off', 'chcp 65001 >nul', 'title Claude Code', `"${claude.replaceAll('%', '%%')}" auth login`, 'echo.', 'pause', ''].join('\r\n'));
      await shell.openPath(f);
    } else if (process.platform === 'darwin') {
      const f = join(this.root, 'login.command');
      writeFileSync(f, `#!/bin/sh\n'${claude.replaceAll("'", `'\\''`)}' auth login\n`);
      chmodSync(f, 0o755);
      await shell.openPath(f);
    } else { this.problem = '請在終端機執行 claude auth login，登入後再檢查一次。'; this.out.desk(this.view()); }
  }

  /** Coming back from the terminal, the sign-in may be there. */
  lookAgain(): void { if (['unknown', 'signedout', 'missing', 'problem'].includes(this.link.state)) void this.check(); }

  // ---- talking

  async say(given: string): Promise<void> {
    const text = typeof given === 'string' ? given.trim().slice(0, 50_000) : '';
    if (!text || this.busy) return;
    const stop = new AbortController();
    this.busy = stop;
    const past = this.messages;
    const mine: Message = { id: randomUUID(), who: 'me', parts: [{ type: 'text', text }], at: Date.now(), state: 'done', problem: null };
    let hers: Message = { id: randomUUID(), who: 'her', parts: [], at: Date.now(), state: 'writing', problem: null };
    this.messages = [...past, mine, hers].slice(-200);
    const put = (patch: Partial<Message>, now = false) => { hers = { ...hers, ...patch }; this.messages = this.messages.map((m) => (m.id === hers.id ? hers : m)); this.tellChat(now); };
    this.tellChat(true);
    this.out.cue({ type: 'begin' });
    this.out.changed();
    // the pieces the answer is put together from
    let raw = '';
    let marks: Parameters<typeof compose>[1] = [];
    const works: Work[][] = [];
    const asks: Answered[][] = [];
    const show = (now = false) => {
      const parts = compose(raw, marks, works, asks);
      put({ parts }, now);
      this.out.cue({ type: 'said', texts: parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])) });
    };
    try {
      if (this.link.state !== 'ready') await this.check();
      if (!this.claude || this.link.state === 'missing') { put({ state: 'failed', problem: '這台電腦還沒有 Claude Code。到「設定 → 秘書 → 連線」照步驟安裝。' }); return; }
      if (this.link.state === 'signedout') { put({ state: 'failed', problem: 'Claude Code 還沒登入。到「設定 → 秘書 → 連線」按「登入」。' }); return; }
      mkdirSync(this.room, { recursive: true });
      const names = ready(this.settings.bots).map((b) => b.name);
      let mood: string | null = null;
      const onText = (all: string) => {
        raw = all;
        const m = readMood(all).mood;
        if (m && m !== mood) { mood = m; this.out.cue({ type: 'mood', mood: m }); }
        show();
      };
      const onTool = (name: string) => {
        const kind = name === 'AskUserQuestion' ? 'ask' as const : name === 'mcp__desk__assign' ? 'works' as const : null;
        if (kind) { marks.push({ kind, at: raw.trimEnd().length }); show(); }
      };
      const onAsk = async (given: unknown, signal: AbortSignal): Promise<Record<string, string> | null> => {
        const questions = cleanQuestions(given);
        if (!questions.length) return null;
        const mine = asks.push(questions.map((q) => ({ question: q.question, answer: null }))) - 1;
        const answers = await this.wait({ id: randomUUID(), questions }, AbortSignal.any([signal, stop.signal]), show);
        if (answers) asks[mine] = questions.map((q, i) => ({ question: q.question, answer: answers[i]! }));
        show(true);
        // Claude knows its questions by their full words, which may have been shortened to be shown
        const full = (given as { question: string }[]).filter((q) => typeof q?.question === 'string' && q.question.trim());
        return answers && Object.fromEntries(answers.map((a, i) => [full[i]!.question, a]));
      };
      const ask = (prompt: string, resume: string | null) => run({
        claude: this.claude!, prompt, system: secretaryPrompt(this.settings), model: this.settings.model, ability: this.settings.web ? 'web' : 'think', cwd: this.room, signal: stop.signal, resume, keep: true, onText, onTool, onAsk,
        ...(names.length ? { servers: { desk: assignServer(names, (jobs) => { const mine = works.push([]) - 1; return this.assign(jobs, stop.signal, (w) => { works[mine] = w; show(); this.out.cue({ type: 'works', works: w.map((x) => ({ name: x.name, doing: x.doing, state: x.state })) }); }); }) } } : {}),
      });
      let r = await ask(this.session ? text : withHistory(past, text), this.session);
      // the talk is kept by Claude Code, which tidies up old ones
      if (r.problem && this.session && !r.text && !works.length && !asks.length && /no conversation|session/i.test(r.problem.detail)) { this.session = null; raw = ''; marks = []; r = await ask(withHistory(past, text), null); }
      if (r.session) this.session = r.session;
      if (r.text.length >= raw.trim().length) raw = r.text;
      show();
      if (stop.signal.aborted) put({ state: 'stopped' });
      else if (r.problem) {
        const why = explain(r.problem.code, r.problem.detail);
        if (why.signedout) { this.link = { state: 'signedout' }; this.out.desk(this.view()); }
        put({ state: 'failed', problem: why.text });
      } else put({ state: 'done', ...(hers.parts.length ? {} : { parts: [{ type: 'text', text: '（沒有回覆內容）' }] }) });
    } catch (e) {
      console.error(e);
      put({ state: 'failed', problem: '出了意料之外的問題，再試一次。' });
    } finally {
      this.busy = null;
      if (hers.problem) this.out.cue({ type: 'said', texts: [...hers.parts.flatMap((p) => (p.type === 'text' ? [p.text] : [])), hers.problem] });
      this.out.cue({ type: 'end' });
      this.tellChat(true);
      this.out.changed();
    }
  }

  /** Puts questions in front of the user and waits, for as long as it takes. */
  private wait(ask: Ask, signal: AbortSignal, show: (now?: boolean) => void): Promise<string[] | null> {
    return new Promise((ok) => {
      const done = (answers: string[] | null) => {
        signal.removeEventListener('abort', gone);
        if (this.asking?.ask.id === ask.id) this.asking = null;
        this.out.cue({ type: 'ask', ask: null });
        ok(answers);
      };
      const gone = () => done(null);
      if (signal.aborted) { ok(null); return; }
      signal.addEventListener('abort', gone, { once: true });
      this.asking = { ask, done };
      show(true);
      this.out.cue({ type: 'ask', ask });
    });
  }

  /** Sends the helpers out, a few at a time, and comes back with all their reports. */
  private async assign(jobs: Handed[], signal: AbortSignal, show: (w: Work[]) => void): Promise<string> {
    const team = ready(this.settings.bots);
    const works: Work[] = jobs.map((j) => {
      const b = team.find((x) => x.name === j.bot.trim()) ?? team.find((x) => j.bot.includes(x.name));
      return { id: randomUUID(), bot: b?.id ?? '', name: b?.name ?? j.bot.slice(0, 12), task: j.task, state: b ? 'waiting' : 'failed', doing: '', report: b ? '' : '沒有這個子機器人', folder: b?.folder ?? null, changed: [] };
    });
    const put = (w: Work, patch: Partial<Work>) => { Object.assign(w, patch); show(works.map((x) => ({ ...x }))); };
    show(works.map((x) => ({ ...x })));
    const queue = works.filter((w) => w.bot);
    // two that change files in the same place would write over each other, so they go one after the other
    const held: string[] = [];
    let free = () => {};
    let freed = new Promise<void>((r) => { free = r; });
    const next = async (): Promise<Work | undefined> => {
      while (queue.length) {
        const i = signal.aborted ? 0 : queue.findIndex((w) => { const b = team.find((x) => x.id === w.bot)!; return !b.folder || !b.write || !held.some((h) => within(h, b.folder!) || within(b.folder!, h)); });
        if (i >= 0) {
          const w = queue.splice(i, 1)[0]!;
          const b = team.find((x) => x.id === w.bot)!;
          // held at once, before the next worker looks
          if (b.folder && b.write) held.push(b.folder);
          return w;
        }
        await freed;
      }
      return undefined;
    };
    const done = (w: Work) => {
      const b = team.find((x) => x.id === w.bot)!;
      if (b.folder && b.write) { held.splice(held.indexOf(b.folder), 1); free(); freed = new Promise((ok) => { free = ok; }); }
    };
    const worker = async () => {
      for (let w = await next(); w; done(w), w = await next()) {
        if (signal.aborted) { put(w, { state: 'stopped' }); continue; }
        const bot = team.find((b) => b.id === w!.bot)!;
        const mine = w;
        const own = new AbortController();
        const both = AbortSignal.any([own.signal, signal]);
        const { folder } = bot;
        if (folder && !existsSync(folder)) { put(w, { state: 'failed', report: `工作目錄找不到了：${folder}\n可能搬走或改名了，請到「設定 → 子機器人」重新選。` }); continue; }
        this.jobs.set(w.id, own);
        put(w, { state: 'working', doing: '正在想' });
        try {
          const r = await run({
            claude: this.claude!, prompt: w.task, system: botPrompt(bot), model: bot.model === 'auto' ? this.settings.model : bot.model, ability: bot.ability,
            cwd: folder ?? this.room, ...(folder ? { folder: { write: bot.write }, onChanged: (f: string) => { if (!mine.changed.includes(f)) put(mine, { changed: [...mine.changed, f] }); } } : {}), signal: both, onTool: (n, i) => put(mine, { doing: doing(n, i) }), onText: () => { if (mine.doing !== '正在寫報告') put(mine, { doing: '正在寫報告' }); },
          });
          if (both.aborted) put(w, { state: 'stopped', doing: '', report: r.text });
          else if (r.problem) put(w, { state: 'failed', doing: '', report: [explain(r.problem.code, r.problem.detail).text, r.text].filter(Boolean).join('\n\n') });
          else put(w, { state: 'done', doing: '', report: r.text || '（沒有內容）' });
        } catch (e) { console.error(e); put(w, { state: 'failed', doing: '', report: '沒有正常完成。' }); }
        this.jobs.delete(w.id);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, worker));
    const word = { waiting: '沒有開始', working: '沒有做完', done: '完成', stopped: '被使用者停止', failed: '失敗' };
    return works.map((w) => `<報告 子機器人="${w.name}" 狀態="${word[w.state]}">\n${w.changed.length ? `（實際改到的檔案：${w.changed.slice(0, 50).join('、')}）\n` : ''}${w.report.length > REPORT ? `${w.report.slice(0, REPORT)}\n（後面太長，省略了）` : w.report}\n</報告>`).join('\n\n');
  }
}
