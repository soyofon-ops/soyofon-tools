import { app, BrowserWindow, desktopCapturer, globalShortcut, ipcMain, Menu, nativeImage, nativeTheme, net, Notification, protocol, screen, shell, Tray } from 'electron';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CH } from '../shared/channels';
import { layout, pulledWidth } from '../shared/clock-layout';
import type { Bubble } from '../shared/speaker';
import { cleanRatio, FIGURE_HIGH, FIGURE_LOW, FIGURE_SMALL, FIGURE_USUAL, figureLayout, pulledFigure, refit, USUAL_RATIO, type Shape } from '../shared/figure-layout';
import { panelPlace } from '../shared/geometry';
import { keyName } from '../shared/keys';
import { JOBS } from '../shared/rotation/jobs';
import { Judge, type Beat, type MonitorView } from '../shared/monitor';
import { cleanClock, cleanFigureWindow, cleanMonitor, cleanTools, cleanTrack, toolOf, type Saved } from '../shared/settings';
import { ready, type Cue, type DeskCommand } from '../shared/secretary';
import { spoken } from '../shared/remind';
import { timeOf } from '../shared/schedule';
import { pulledTrack, trackLayout, Transport, tuneOf } from '../shared/track';
import type { AppState, CheckId, ClockSettings, Command, FigureWindow, MitigationPage, MonitorSettings, Rect, Region, SettingsPage, ToolId, TrackKey, TrackSettings } from '../shared/types';
import type { Moment, Shown } from '../preload';
import trayIcon from '../../resources/tray.png?asset';
import menuIcon from '../../resources/trayTemplate.png?asset';
import winIcon from '../../resources/icon.ico?asset';
import { Floating, type Place } from './floating';
import { isFullscreen, prepare } from './fullscreen';
import { Recorder } from './recorder';
import { lastOf } from '../shared/mitigation/file';
import * as fflogs from './fflogs';
import * as mitigations from './mitigations';
import * as plans from './plans';
import { BubbleWindow } from './secretary/bubble';
import { FleetWindow } from './secretary/fleet';
import { Desk } from './secretary/desk';
import { version } from './build';
import { Updates } from './update';
import { flush, load, save } from './store';

type Page = 'clock' | 'panel' | 'settings' | 'rotation' | 'mitigation' | 'track' | 'select' | 'watch' | 'figure' | 'chat' | 'bubble' | 'fleet';
const LOCK_KEY = 'Control+Alt+L';
const RECORD_KEY = 'Control+Alt+R';
const PANEL_WIDTH = 332;

let saved: Saved;
let state: AppState;
let trackSeen = false;
/** The play head lives here, not in a window, so shortcuts and windows always agree. */
let head: Transport;
const judge = new Judge(0.15);
let tray: Tray | null = null;
let trayMenu: Menu | null = null;
let clock: Floating;
let track: Floating;
let figure: Floating;
let bubble: BubbleWindow;
let fleet: FleetWindow;
let chat: BrowserWindow | null = null;
let desk: Desk;
let updates: Updates;
let panel: BrowserWindow | null = null;
let settings: BrowserWindow | null = null;
let rotation: BrowserWindow | null = null;
let mitigation: BrowserWindow | null = null;
let watch: BrowserWindow | null = null;
let selectors: { win: BrowserWindow; display: Electron.Display }[] = [];
const recorder = new Recorder();

// ---- windows

function open(page: Page, options: Electron.BrowserWindowConstructorOptions): BrowserWindow {
  const win = new BrowserWindow({
    show: false,
    ...options,
    webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), sandbox: true, contextIsolation: true, spellcheck: false, ...options.webPreferences },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  const dev = process.env['ELECTRON_RENDERER_URL'];
  void (dev ? win.loadURL(`${dev}/${page}/index.html`) : win.loadFile(join(import.meta.dirname, `../renderer/${page}/index.html`)));
  return win;
}

function openSettings(page?: SettingsPage): void {
  hidePanel();
  if (!settings) {
    const a = screen.getPrimaryDisplay().workAreaSize;
    settings = open('settings', { width: Math.min(900, a.width), height: Math.min(860, a.height), minWidth: 780, minHeight: 480, useContentSize: true, backgroundColor: '#052430', autoHideMenuBar: true, title: '設定', icon: process.platform === 'win32' ? winIcon : trayIcon });
    const w = settings;
    w.once('ready-to-show', () => { w.show(); if (page) w.webContents.send(CH.page, page); });
    w.on('focus', () => desk.lookAgain());
    w.on('closed', () => { settings = null; });
    return;
  }
  if (settings.isMinimized()) settings.restore();
  settings.show();
  settings.focus();
  if (page) settings.webContents.send(CH.page, page);
}

/** The planner and the mitigation timeline: big windows of the same size, one of each. */
function openTool(page: 'rotation' | 'mitigation', title: string, now: BrowserWindow | null, tell?: (w: BrowserWindow) => void): BrowserWindow {
  hidePanel();
  if (now) {
    if (now.isMinimized()) now.restore();
    now.show();
    now.focus();
    tell?.(now);
    return now;
  }
  const a = screen.getPrimaryDisplay().workAreaSize;
  const w = open(page, { width: Math.min(1280, a.width), height: Math.min(892, a.height), minWidth: 1000, minHeight: 680, useContentSize: true, backgroundColor: '#052430', autoHideMenuBar: true, title, icon: process.platform === 'win32' ? winIcon : trayIcon });
  w.once('ready-to-show', () => { w.show(); tell?.(w); });
  return w;
}

function openRotation(page?: 'plan' | 'skills'): void {
  if (!state.tools.ff14) return;
  const fresh = !rotation;
  rotation = openTool('rotation', '排軸器', rotation, page && ((w) => w.webContents.send(CH.rotationPage, page)));
  if (fresh) rotation.on('closed', () => { rotation = null; });
}

function openMitigation(page?: MitigationPage): void {
  if (!state.tools.ff14) return;
  const fresh = !mitigation;
  mitigation = openTool('mitigation', '減傷軸', mitigation, page && ((w) => w.webContents.send(CH.mitigationPage, page)));
  if (fresh) mitigation.on('closed', () => { mitigation = null; });
}

function openChat(): void {
  if (!state.tools.secretary) return;
  hidePanel();
  if (chat) { if (chat.isMinimized()) chat.restore(); chat.show(); chat.focus(); return; }
  const a = screen.getPrimaryDisplay().workAreaSize;
  chat = open('chat', { width: Math.min(880, a.width), height: Math.min(700, a.height), minWidth: 620, minHeight: 460, useContentSize: true, backgroundColor: '#052430', autoHideMenuBar: true, title: state.helper.name, icon: process.platform === 'win32' ? winIcon : trayIcon });
  const w = chat;
  w.once('ready-to-show', () => w.show());
  w.on('focus', () => desk.lookAgain());
  w.on('page-title-updated', (e) => e.preventDefault());
  w.on('closed', () => { chat = null; });
}

let panelHidAt = 0;
let panelHeight = 300;

function hidePanel(): void {
  if (!panel?.isVisible()) return;
  panelHidAt = Date.now();
  panel.hide();
}

function putPanel(): void {
  if (!panel || !tray) return;
  const t = tray.getBounds();
  const work = (t.width ? screen.getDisplayMatching(t) : screen.getPrimaryDisplay()).workArea;
  const size = { width: PANEL_WIDTH, height: panelHeight };
  panel.setBounds({ ...panelPlace(t, size, work), ...size });
}

function togglePanel(): void {
  // clicking the tray icon takes the focus away first, which already closed the panel
  if (Date.now() - panelHidAt < 250) return;
  if (panel?.isVisible()) { hidePanel(); return; }
  if (!panel) {
    panel = open('panel', { width: PANEL_WIDTH, height: panelHeight, frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#052430', title: '桌面小工具' });
    panel.setAlwaysOnTop(true, 'pop-up-menu');
    panel.on('blur', hidePanel);
    panel.once('ready-to-show', () => { putPanel(); panel?.show(); panel?.focus(); });
    return;
  }
  putPanel();
  panel.show();
  panel.focus();
}

// ---- the tools

/** Whether each is out on the screen. One that is not used never is, whatever its own switch says. */
const clockOut = () => state.tools.clock && state.clock.visible;
const secretaryOut = () => state.tools.secretary && state.secretary.visible;
const trackOut = () => state.tools.ff14 && state.track.visible;

function setTool(id: ToolId, on: boolean): void {
  const tools = cleanTools({ ...state.tools, [id]: on }, state.tools);
  if (tools[id] === state.tools[id]) return;
  if (!on) {
    if (id === 'secretary') {
      if (calling) { clearInterval(calling); calling = null; }
      bubble.close();
      desk.rest();
      chat?.close();
    } else if (id === 'ff14') {
      closeSelectors();
      setTrack({ visible: false });
      if (state.recording) stopRecording();
      set({ watching: false });
      rotation?.close();
      mitigation?.close();
    }
    set({ tools });
  } else {
    if (id === 'secretary') desk.wake();
    // ticked to be used, so it shows at once. The track is different: floating over a game is always a choice of its own
    set({ tools, ...(id === 'clock' ? { clock: { ...state.clock, visible: true } } : id === 'secretary' ? { secretary: { ...state.secretary, visible: true } } : {}) });
    if (id === 'clock') clock.settle();
    if (id === 'secretary') figure.settle();
  }
  syncWatch();
  listen();
}

// ---- the clock

function centred(width: number, size: { width: number; height: number }, down = 0.5): Place {
  const a = screen.getPrimaryDisplay().workArea;
  return { x: Math.round(a.x + (a.width - size.width) / 2), y: Math.round(a.y + (a.height - size.height) * down), width };
}
const clockHome = (): Place => centred(480, layout(state.clock.theme, 480).window);

let coveredByFullscreen = false;

/** On a Mac a window belongs to one desktop unless it is told otherwise. */
function everywhere(win: BrowserWindow | null | undefined): BrowserWindow | null | undefined {
  if (process.platform === 'darwin') win?.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: !state.hideInFullscreen, skipTransformProcessType: true });
  return win;
}

const seeThrough = (page: Page, title: string, more: Electron.BrowserWindowConstructorOptions = {}) => (size: { width: number; height: number }, at: Place) => everywhere(open(page, {
  // on a Mac: the first click counts, and typing into it leaves the program in front where it is
  ...(process.platform === 'darwin' ? { type: 'panel', acceptFirstMouse: true } : {}),
  x: at.x, y: at.y, ...size, transparent: true, frame: false, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
  // never takes the keyboard away from the game
  focusable: false, skipTaskbar: true, backgroundColor: '#00000000', title, ...more,
}))!;

function makeClock(at: Place | null): Floating {
  return new Floating({
    create: seeThrough('clock', '桌面時鐘'),
    layout: (w) => layout(state.clock.theme, w),
    pulled: (w, dx, dy) => pulledWidth(state.clock.theme, w, dx, dy),
    used: () => state.tools.clock,
    shown: () => clockOut() && !(state.hideInFullscreen && coveredByFullscreen),
    locked: () => state.clock.locked,
    pinned: () => state.clock.pinned,
    stretch: () => state.resizeMode === 'stretch',
    settled: remember,
  }, at ?? clockHome());
}

function applyClock(): void {
  clock.apply();
  everywhere(clock.win);
}

setInterval(() => {
  if (!state) return;
  if (state.hideInFullscreen && process.platform === 'win32') {
    const now = isFullscreen();
    if (now !== coveredByFullscreen) { coveredByFullscreen = now; applyClock(); applyFigure(); }
  }
  clock.raise();
  track.raise();
  figure.raise();
  // also brings them back once she is on the screen again
  fleet.update();
  fleet.raise();
  bubble.raise();
  tellNews();
  // a plan that ran to its end waits at the countdown again
  if (head.running && head.over(performance.now()) > 3) { head.reset(); tellTrack(); }
}, 1000);

// ---- the secretary

/** What the window is cut to at the moment. */
let shape: Shape | null = null;
const ratio = () => (shape ? cleanRatio(shape.height / shape.width) : USUAL_RATIO);
const figureNow = () => figureLayout(figure.place.width, ratio());

/** Another model, or more or less of the same one: the window follows. */
function followShape(): void {
  const f = desk.view().figures.find((x) => x.id === desk.settings.figure);
  if (!f?.shape || (shape && shape.id === f.id && shape.width === f.shape.width && shape.height === f.shape.height)) return;
  const next: Shape = { id: f.id, ...f.shape };
  figure.endDrag();
  figure.place = refit(figure.place, shape, next);
  shape = next;
  figure.settle();
}

function setHeight(height: number): void {
  if (!Number.isFinite(height)) return;
  const was = figureNow().window;
  const width = Math.min(FIGURE_HIGH, Math.max(FIGURE_LOW, height)) / ratio();
  const next = figureLayout(width, ratio());
  figure.place = { x: Math.round(figure.place.x + (was.width - next.window.width) / 2), y: figure.place.y + was.height - next.window.height, width };
  figure.settle();
}

const figureHome = (): Place => {
  const a = screen.getPrimaryDisplay().workArea;
  const l = figureLayout(FIGURE_USUAL / ratio(), ratio());
  return { x: a.x + a.width - l.window.width - 24, y: a.y + a.height - l.window.height, width: l.frame.width };
};

function makeFigure(at: Place | null): Floating {
  return new Floating({
    create: seeThrough('figure', '秘書'),
    layout: (w) => figureLayout(w, ratio()),
    pulled: (w, dx, dy) => pulledFigure(w, dx, dy, ratio()),
    shown: () => secretaryOut() && !(state.hideInFullscreen && coveredByFullscreen),
    locked: () => state.secretary.through,
    fixed: () => state.secretary.locked,
    small: () => figureNow().frame.height < FIGURE_SMALL,
    pinned: () => state.secretary.pinned,
    // the picture is redrawn for each size, so it always follows the corner
    stretch: () => false,
    settled: () => {
      remember();
      const figureHeight = figureNow().frame.height;
      if (figureHeight !== state.figureHeight) { state = { ...state, figureHeight }; broadcast(CH.state, state); }
    },
    brief: true,
    moved: () => { bubble.follow(); fleet.update(); },
    hovered: () => fleet.update(),
  }, at ?? figureHome());
}

/** Where she stands on the screen, or null while she is not there. */
function standing(): Rect | null {
  if (!figure.win?.isVisible()) return null;
  const f = figureNow().frame;
  return { ...f, x: figure.place.x + f.x, y: figure.place.y + f.y };
}

function makeFleet(): FleetWindow {
  return new FleetWindow({
    create: (r) => seeThrough('fleet', '子機器人')({ width: r.width, height: r.height }, { x: r.x, y: r.y, width: r.width }),
    frame: standing,
    shown: () => desk.view().look?.show ?? 100,
    ufos: () => (state.secretary.ufos ? desk.ufos : []),
    bubble: () => bubble.open,
    buttons: () => figure.buttons,
    pinned: () => state.secretary.pinned,
    opacity: () => state.secretary.opacity,
  });
}

function makeBubble(): BubbleWindow {
  return new BubbleWindow({
    create: (r) => seeThrough('bubble', '秘書的話')({ width: r.width, height: r.height }, { x: r.x, y: r.y, width: r.width }),
    frame: standing,
    shown: () => desk.view().look?.show ?? 100,
    words: () => state.secretary.words,
    pinned: () => state.secretary.pinned,
    ask: () => desk.ask,
    news: () => (state.secretary.words ? desk.news : null),
    looks: () => ({ name: state.helper.name, style: state.secretary.bubble, opacity: state.secretary.opacity, locked: state.secretary.through, busy: state.helper.busy, bots: ready(desk.settings.bots) }),
    greet: () => desk.greet(),
    turned: () => fleet.update(),
    typing: (on) => figure.win?.webContents.send(CH.bubbleStay, on),
    hold: (on) => figure.win?.webContents.send(CH.bubbleHold, on),
  });
}

/** The bubble to type in. If she was put away she comes back for it; where she cannot stand, the talk window has to do. */
let calling: NodeJS.Timeout | null = null;
function speak(): void {
  if (calling || !state.tools.secretary) return;
  hidePanel();
  if (!state.secretary.visible) setSecretary({ visible: true });
  if (state.hideInFullscreen && coveredByFullscreen) { openChat(); return; }
  if (bubble.placed) { bubble.speak(); return; }
  const from = Date.now();
  calling = setInterval(() => {
    if (!bubble.placed && Date.now() - from < 5000) return;
    clearInterval(calling!);
    calling = null;
    if (bubble.placed) bubble.speak(); else openChat();
  }, 80);
}
/** The same shortcut puts it away again. */
const speakKey = () => { if (bubble.listening) bubble.close(); else speak(); };

/** Her window, which also keeps time for the bubble, hears everything first. */
function cue(c: Cue): void {
  figure.win?.webContents.send(CH.cue, c);
  if (c.type !== 'ask') return;
  // a question nobody can see would wait forever
  if (c.ask && !state.secretary.visible && !chat) openChat();
  bubble.update();
}

/** What a helper did by the clock is said in the bubble, or by the system when she is away. During a game it waits. */
let notice: Notification | null = null;
let noticed = '';
let announced = '';
function tellNews(): void {
  if (!state || !bubble || !state.tools.secretary) return;
  tellDue();
  const n = desk.news;
  // a reminder that had to wait for an answer being typed comes up after it
  const key = n ? `${n.id} ${n.more} ${bubble.ringing ?? ''}` : '';
  if (n && state.hideInFullscreen && coveredByFullscreen) return;
  if (!n || (state.secretary.visible && state.secretary.words)) {
    if (key !== announced && (!n || bubble.placed)) { announced = key; bubble.update(); }
    return;
  }
  desk.passed(n.id);
  notify(n.from, n.text, n.id);
}
/** Said by the system. A click opens the report, if there is one. */
function notify(title: string, body: string, report: string, silent = false): void {
  noticed = report;
  if (process.platform === 'win32') tray?.displayBalloon({ iconType: 'none', title, content: body, noSound: silent });
  else if (Notification.isSupported()) {
    notice = new Notification({ title, body, silent });
    notice.on('click', () => { if (report) desk.do({ type: 'run.open', id: report }); });
    notice.show();
  }
}

/** Reminders that were already called out, with the time they were for: one put off is called out again. */
const rung = new Set<string>();
/** A reminder that nobody notices is worth nothing: it makes a sound once, and where the bubble cannot be seen the system says it. */
function tellDue(): void {
  const covered = state.hideInFullscreen && coveredByFullscreen;
  const beside = state.secretary.visible && state.secretary.words;
  let sound = false;
  for (const r of desk.due) {
    const key = `${r.id} ${r.at}`;
    if (rung.has(key)) continue;
    // she is only just coming up
    if (beside && !covered && !figure.win?.isVisible()) continue;
    rung.add(key);
    sound = true;
    // on a Mac nothing tells whether something in full screen hides her
    if (!beside || covered || (state.hideInFullscreen && process.platform === 'darwin')) notify(`${timeOf(r.at)} 的提醒`, spoken(r, Date.now()), '', true);
    // hidden by a game she still says it afterwards. Put away, that was all
    if (!beside) desk.passed(r.id);
  }
  if (!sound || !state.secretary.chime) return;
  if (figure.win?.isVisible()) cue({ type: 'chime' }); else shell.beep();
}

let eyes: NodeJS.Timeout | null = null;
function applyFigure(): void {
  figure.apply();
  everywhere(figure.win);
  everywhere(bubble?.win);
  everywhere(fleet?.win);
  if (figure.win && !eyes) {
    let last = '';
    eyes = setInterval(() => {
      if (!figure.win?.isVisible()) return;
      const p = screen.getCursorScreenPoint();
      const f = figureNow().frame;
      const x = (p.x - figure.place.x - f.x - f.width / 2) / (f.width / 2);
      const y = (p.y - figure.place.y - f.y - f.height / 2) / (f.height / 2);
      const key = `${x.toFixed(2)},${y.toFixed(2)}`;
      if (key !== last) { last = key; figure.win.webContents.send(CH.eyes, { x, y }); }
    }, 50);
  } else if (!figure.win && eyes) { clearInterval(eyes); eyes = null; }
  if (!figure.win) bubble.show({ kind: 'none' }); else bubble.update();
  fleet.update();
}

function setSecretary(patch: Partial<FigureWindow>): void {
  const first = !state.secretary.visible && patch.visible;
  const { key } = state.secretary;
  set({ secretary: cleanFigureWindow({ ...state.secretary, ...patch }, state.secretary) });
  if (first) figure.settle();
  if (key !== state.secretary.key) listen();
}

const helper = (): AppState['helper'] => ({ name: desk.settings.persona.name.trim() || '秘書', busy: desk.working });

function deskChanged(): void {
  const h = helper();
  if (h.name === state.helper.name && h.busy === state.helper.busy) return;
  if (h.name !== state.helper.name) chat?.setTitle(h.name);
  set({ helper: h });
}

const tellDesk = (channel: string, value: unknown) => { for (const w of [figure.win, chat, settings]) if (w && !w.isDestroyed()) w.webContents.send(channel, value); };

/** The drawing pages get the model's files from here and from nowhere else. */
function serveFigures(): void {
  protocol.handle('figure', async (req) => {
    const u = new URL(req.url);
    const file = desk.file(u.hostname, u.pathname.slice(1));
    if (!file) return new Response(null, { status: 404 });
    try {
      const r = await net.fetch(pathToFileURL(file).href);
      return new Response(r.body, { status: r.status, headers: { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.json') ? 'application/json' : r.headers.get('content-type') ?? 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' } });
    } catch { return new Response(null, { status: 404 }); }
  });
}

// ---- the track over the game

/** Boss attacks belong to a whole fight, not to a loop being practised. */
const bossRow = () => plans.current().view.boss && state.track.mode === 'plan';
const trackHome = (): Place => centred(800, trackLayout(800, bossRow()).window, 0.62);

function makeTrack(at: Place | null): Floating {
  return new Floating({
    // it has to keep its beat, so it is never slowed down
    create: seeThrough('track', '浮動軸', { webPreferences: { backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } }),
    layout: (w) => trackLayout(w, bossRow()),
    pulled: (w, dx) => pulledTrack(w, dx),
    shown: trackOut,
    locked: () => state.track.locked,
    pinned: () => true,
    stretch: () => state.resizeMode === 'stretch',
    settled: remember,
    brief: true,
  }, at ?? trackHome());
}

const moment = (): Moment => ({ t: head.time(performance.now()), running: head.running, gate: head.gate });
const tellTrack = () => { track.win?.webContents.send(CH.trackMoved, moment()); };

function planName(): AppState['plan'] {
  const f = plans.current();
  return { job: JOBS[f.job]!.name, name: f.plans.find((p) => p.id === f.current[f.job])!.name || '未命名' };
}

/** The plan, its loop or the way it is played changed. */
function loadTune(): void {
  head.load(tuneOf(plans.current(), state.track.mode), performance.now());
  tellTrack();
}

function planChanged(f: unknown): void {
  const row = bossRow();
  const file = plans.save(f);
  track.win?.webContents.send(CH.trackFile, file);
  loadTune();
  if (row !== bossRow()) track.settle();
  const plan = planName();
  if (plan.job !== state.plan.job || plan.name !== state.plan.name) set({ plan });
}

function doTrack(action: TrackKey): void {
  if (!state.track.visible) return;
  if (action === 'restart') judge.reset();
  head[action](performance.now());
  beatMonitor(true);
  tellTrack();
}

function setTrack(patch: Partial<TrackSettings>): void {
  const before = state.track;
  const next = cleanTrack({ ...before, ...patch }, before);
  if (!state.trackOffered) next.visible = false;
  set({ track: next });
  if (next.mode !== before.mode) { loadTune(); track.settle(); }
  if (next.lead !== before.lead) { head.lead = next.lead; if (!head.running && head.time(0) < 0) head.reset(); tellTrack(); }
  if (next.visible && !before.visible) {
    head.reset();
    track.settle();
    if (!trackSeen) { trackSeen = true; remember(); openSettings('track'); }
  }
  if (next.visible !== before.visible) syncWatch();
  if (next.visible !== before.visible || JSON.stringify(next.keys) !== JSON.stringify(before.keys)) listen();
}

// ---- watching the GCD while the track is open

const monitoring = () => state.monitor.on && state.track.visible;
let monitorTimer: NodeJS.Timeout | null = null;
let shownKey = '';

const OFF: Pick<MonitorView, 'phase'> = { phase: 'off' };
const monitorView = (now = performance.now()): MonitorView => ({ ...judge.view(now), ...(monitoring() ? (state.region && !state.regionProblem ? {} : { phase: 'covered' as const }) : OFF) });

/** Looks at the time some 25 times a second and tells the windows when something changed. */
function beatMonitor(always = false): void {
  const now = performance.now();
  if (monitoring()) {
    const at = [head.time(now), head.reach(now)];
    const away = bossRow() && at[1]! > 0 && plans.current().plans.find((p) => p.id === plans.current().current[plans.current().job])!.hits.some((h) => h.kind === 'away' && at.some((t) => t >= h.t && t < h.t + h.d));
    judge.setAway(away, now);
  }
  const view = monitorView(now);
  // it only waits for presses it can see. Before the first one it cannot know yet, so it waits there too
  const sees = !['off', 'covered', 'searching'].includes(view.phase) || (view.phase === 'searching' && head.time(now) <= 0);
  const gate = head.gate;
  head.setFollow(state.monitor.follow && sees, now);
  if (head.gate !== gate) tellTrack();
  const key = [view.phase, view.tag?.id, view.stats.count, view.endsIn === null ? '' : Math.round((view.endsIn * 1000 + now) / 20)].join();
  if (!always && key === shownKey) return;
  shownKey = key;
  broadcast(CH.monitor, view);
}

function hearWatcher(b: Beat): void {
  if (!monitoring()) return;
  const now = performance.now();
  const fresh = !head.running && head.time(now) <= 0;
  const pressed = judge.hear(b, now);
  beatMonitor();
  if (pressed === null) return;
  const was = head.running;
  head.pressed(pressed, now);
  // the wait before the pull is nobody's fault
  if (fresh && head.running && !was) { judge.reset(); beatMonitor(true); }
  tellTrack();
}

function setMonitor(patch: Partial<MonitorSettings>): void {
  const before = state.monitor;
  const next = cleanMonitor({ ...before, ...patch }, before);
  if (!state.trackOffered) next.on = false;
  judge.tolerance = next.tolerance;
  set({ monitor: next });
  if (next.on && !before.on) {
    if (!state.track.visible) setTrack({ visible: true });
    if (!state.region || state.regionProblem) pickRegion();
  }
  if (next.on !== before.on) syncWatch();
  beatMonitor(true);
}

/** Whether the framed place still means what it meant when it was framed. */
function regionProblem(region: Region | null): string | null {
  if (!region) return null;
  const d = screen.getAllDisplays().find((x) => x.id === region.displayId);
  if (!d) return '框選時的那個螢幕不見了，請重新框選';
  return d.bounds.width === region.displayWidth && d.bounds.height === region.displayHeight ? null : '螢幕的解析度或縮放變了，請重新框選';
}

function displaysChanged(): void {
  const problem = regionProblem(state.region);
  if (problem !== state.regionProblem) { set({ regionProblem: problem }); syncWatch(); beatMonitor(true); }
}

/** Ctrl+Alt+L: everything that floats at once. If anything can still be grabbed it locks, else it unlocks. */
function toggleLock(): void {
  const locked = (clockOut() && !state.clock.locked) || (trackOut() && !state.track.locked) || (secretaryOut() && !state.secretary.through);
  // what is not on the screen keeps its setting
  set({ clock: clockOut() ? { ...state.clock, locked } : state.clock, track: state.track.visible ? { ...state.track, locked } : state.track, secretary: secretaryOut() ? { ...state.secretary, through: locked } : state.secretary });
}

// ---- shortcuts, which work while the game has the keyboard

let keysPaused = false;

/** Those of the track are only taken from other programs while the track is open. */
function listen(): void {
  globalShortcut.unregisterAll();
  if (keysPaused) return;
  const want: [string, () => void][] = [
    [LOCK_KEY, toggleLock],
    ...(state.tools.secretary ? [[state.secretary.key, speakKey] as [string, () => void]] : []),
    ...(state.tools.ff14 ? [[RECORD_KEY, () => (state.recording ? stopRecording() : startRecording())] as [string, () => void]] : []),
    ...(state.track.visible ? (Object.keys(state.track.keys) as TrackKey[]).map((k): [string, () => void] => [state.track.keys[k], () => doTrack(k)]) : []),
  ];
  const taken = want.filter(([k, fn]) => { try { return !globalShortcut.register(k, fn); } catch { return true; } }).map(([k]) => keyName(k));
  if (taken.join() !== state.shortcutsTaken.join()) set({ shortcutsTaken: taken });
}

// ---- choosing the icon to watch

function pickRegion(): void {
  if (selectors.length) return;
  selectors = screen.getAllDisplays().map((display) => {
    const win = open('select', { ...display.bounds, transparent: true, frame: false, resizable: false, hasShadow: false, skipTaskbar: true, backgroundColor: '#00000000' });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.once('ready-to-show', () => { win.setBounds(display.bounds); win.show(); });
    return { win, display };
  });
}

function closeSelectors(): void {
  const all = selectors;
  selectors = [];
  all.forEach((s) => s.win.destroy());
}

// ---- watching

/** Runs the watching window exactly while something needs it. */
function syncWatch(again = false): void {
  const wanted = (state.watching || monitoring()) && !!state.region && !state.regionProblem;
  if (monitoring()) monitorTimer ??= setInterval(beatMonitor, 40);
  else if (monitorTimer) { clearInterval(monitorTimer); monitorTimer = null; judge.forget(); beatMonitor(true); }
  if (watch && (!wanted || again)) {
    if (state.recording) stopRecording();
    const w = watch;
    watch = null;
    judge.forget();
    // give a recording that was just stopped time to hand over its last pictures
    setTimeout(() => { if (!w.isDestroyed()) w.destroy(); }, 400);
    broadcast(CH.reading, null);
  }
  if (wanted && !watch) void startWatch();
}

let starting = 0;
async function startWatch(): Promise<void> {
  const turn = ++starting;
  const region = state.region!;
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
  // something else may have been decided while the screens were listed
  if (turn !== starting || watch || region !== state.region || !(state.watching || monitoring())) return;
  const source = sources.find((s) => s.display_id === String(region.displayId)) ?? (sources.length === 1 ? sources[0] : undefined);
  if (!source) { showReading({ state: 'searching', progress: 0, idle: 0, fps: 0, lastGcd: null, count: 0, slow: [], error: '找不到框選時的那個螢幕，請重新框選。' }); return; }
  const w = open('watch', { width: 200, height: 200, webPreferences: { backgroundThrottling: false } });
  watch = w;
  w.webContents.once('did-finish-load', () => { if (!w.isDestroyed()) w.webContents.send(CH.watchConfig, { region, sourceId: source.id }); });
  w.webContents.on('render-process-gone', () => { if (watch === w) { watch = null; w.destroy(); setTimeout(() => syncWatch(), 1000); } });
}

function showReading(reading: Shown['reading']): void { broadcast(CH.reading, { reading, picture: null } satisfies Shown); }

function startRecording(): void {
  if (!watch || !state.region || state.recording) return;
  recorder.start(resultFolder(), { region: state.region, version: version });
  watch.webContents.send(CH.recordStart);
  set({ recording: { startedAt: Date.now() } });
}

function stopRecording(): void {
  watch?.webContents.send(CH.recordStop);
  set({ recording: null });
}

// ---- state

function broadcast(channel: string, value: unknown): void {
  for (const w of [clock.win, track.win, figure.win, panel, settings, rotation, mitigation, chat]) if (w && !w.isDestroyed()) w.webContents.send(channel, value);
}

function remember(): void {
  saved = { tools: state.tools, clock: state.clock, place: clock.place, track: state.track, trackPlace: track.place, trackSeen, monitor: state.monitor, secretary: state.secretary, secretaryPlace: figure.place, openAtLogin: state.openAtLogin, hideInFullscreen: state.hideInFullscreen, resizeMode: state.resizeMode, region: state.region, checks: state.checks };
  save(saved);
}

function set(patch: Partial<AppState>): void {
  const before = state;
  state = { ...state, ...patch };
  remember();
  if (before.clock.theme !== state.clock.theme) clock.settle();
  applyClock();
  applyFigure();
  track.apply();
  buildMenu();
  broadcast(CH.state, state);
}

const setClock = (patch: Partial<ClockSettings>) => set({ clock: cleanClock({ ...state.clock, ...patch }, state.clock) });

function setApp(patch: Partial<AppState>): void {
  const next: Partial<AppState> = {};
  if (typeof patch.openAtLogin === 'boolean') {
    // only the packed program can start itself; while developing this would register Electron
    if (app.isPackaged && process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: patch.openAtLogin, args: ['--quiet'] });
    next.openAtLogin = patch.openAtLogin;
  }
  if (typeof patch.hideInFullscreen === 'boolean') {
    next.fullscreenProblem = patch.hideInFullscreen ? prepare() : state.fullscreenProblem;
    next.hideInFullscreen = patch.hideInFullscreen && !next.fullscreenProblem;
    coveredByFullscreen = false;
  }
  if (patch.resizeMode === 'live' || patch.resizeMode === 'stretch') next.resizeMode = patch.resizeMode;
  set(next);
}

function writeResult(): void {
  const displays = screen.getAllDisplays().map((d) => ({ size: d.size, scale: d.scaleFactor, hz: d.displayFrequency }));
  try {
    writeFileSync(join(resultFolder(), '測試結果.json'), JSON.stringify({ version: version, system: process.getSystemVersion(), displays, checks: state.checks, resizeMode: state.resizeMode, shortcutsTaken: state.shortcutsTaken, region: state.region }, null, 2));
  } catch (e) { console.error(e); }
}

function resultFolder(): string {
  mkdirSync(state.resultFolder, { recursive: true });
  return state.resultFolder;
}

function run(c: Command): void {
  // a last word from a window that is just closing must not bring its tool back
  const tool = toolOf(c.type);
  if (tool && !state.tools[tool]) return;
  switch (c.type) {
    case 'clock.set': setClock(c.patch); break;
    case 'clock.reset': clock.place = clockHome(); clock.put(); setClock({ visible: true }); break;
    case 'track.set': setTrack(c.patch); break;
    case 'track.do': if (['toggle', 'restart', 'align', 'back'].includes(c.action)) doTrack(c.action); break;
    case 'track.reset': track.place = trackHome(); track.put(); setTrack({ visible: true }); break;
    case 'secretary.set': setSecretary(c.patch); break;
    case 'secretary.reset': figure.place = figureHome(); figure.put(); setSecretary({ visible: true }); break;
    case 'secretary.height': setHeight(c.value); break;
    case 'secretary.talk': bubble.close(); openChat(); break;
    case 'secretary.speak': speak(); break;
    case 'keys.pause': keysPaused = c.value; listen(); break;
    case 'tool.set': if (['clock', 'secretary', 'ff14'].includes(c.id) && typeof c.on === 'boolean') setTool(c.id, c.on); break;
    case 'app.set': setApp(c.patch); break;
    case 'settings.open': openSettings(c.page); break;
    case 'rotation.open': openRotation(c.page); break;
    case 'mitigation.open': openMitigation(c.page); break;
    case 'fflogs.page': void shell.openExternal(fflogs.KEY_PAGE); break;
    case 'fflogs.forget': fflogs.forget(); set({ fflogs: false }); break;
    case 'quit': app.quit(); break;
    case 'region.pick': pickRegion(); break;
    case 'watch.set': set({ watching: c.value && !!state.region }); syncWatch(); break;
    case 'monitor.set': setMonitor(c.patch); break;
    case 'monitor.clear': judge.reset(); beatMonitor(true); break;
    case 'record.set': if (c.value) startRecording(); else stopRecording(); break;
    case 'check.set': if ((['resize', 'lock', 'top', 'watch'] as CheckId[]).includes(c.id)) { set({ checks: { ...state.checks, [c.id]: c.value } }); writeResult(); } break;
    case 'folder.open': void shell.openPath(resultFolder()); break;
    case 'update.look': void updates.ask(); break;
    case 'update.pick': void updates.pick(); break;
    case 'update.install': void updates.install(); break;
  }
}

function buildMenu(): void {
  const c = state.clock;
  const t = state.track;
  const f = state.secretary;
  const name = state.helper.name;
  const tick = (label: string, checked: boolean, on: (v: boolean) => void, enabled = true): Electron.MenuItemConstructorOptions => ({ label, type: 'checkbox', checked, enabled, click: (m) => on(m.checked) });
  const { tools } = state;
  // one entry for each tool that is used, in the order of the settings
  const menu = Menu.buildFromTemplate([
    ...(tools.clock ? [{ label: '時鐘', submenu: [
      tick('顯示', c.visible, (visible) => setClock({ visible })), tick('鎖定（滑鼠穿透）', c.locked, (locked) => setClock({ locked })), tick('永遠置頂', c.pinned, (pinned) => setClock({ pinned })),
      { type: 'separator' as const }, { label: '時鐘設定', click: () => openSettings('clock') },
    ] }] : []),
    ...(tools.secretary ? [{ label: name.replaceAll('&', '&&'), submenu: [
      { label: '說話', click: () => openChat() }, { type: 'separator' as const },
      tick('顯示', f.visible, (visible) => setSecretary({ visible })), tick('固定位置', f.locked, (locked) => setSecretary({ locked })), tick('滑鼠穿透', f.through, (through) => setSecretary({ through })), tick('永遠置頂', f.pinned, (pinned) => setSecretary({ pinned })),
      { type: 'separator' as const }, { label: '秘書設定', click: () => openSettings('secretary') },
    ] }] : []),
    ...(tools.ff14 ? [{ label: 'FF14', submenu: [
      { label: '打開排軸器', click: () => openRotation() },
      { label: '打開減傷軸', click: () => openMitigation() },
      ...(state.trackOffered ? [
        { type: 'separator' as const },
        tick('顯示浮動軸', t.visible, (visible) => setTrack({ visible })), tick('鎖定浮動軸', t.locked, (locked) => setTrack({ locked }), t.visible), tick('GCD 監控', state.monitor.on, (on) => setMonitor({ on })),
        { type: 'separator' as const }, { label: 'FF14 設定', click: () => openSettings('ff14') },
      ] : []),
    ] }] : []),
    ...(tools.clock || tools.secretary || tools.ff14 ? [{ type: 'separator' as const }] : []),
    { label: '設定', click: () => openSettings() },
    { label: '結束', click: () => app.quit() },
  ]);
  trayMenu = menu;
  // on macOS a fixed menu would also take over the left click, which opens the panel
  if (process.platform !== 'darwin') tray?.setContextMenu(menu);
}

const from = (e: { sender: Electron.WebContents }, w: BrowserWindow | null | undefined) => !!w && !w.isDestroyed() && e.sender === w.webContents;

const floats = () => [clock, track, figure];
const sendPictures = () => track.win?.webContents.send(CH.trackPictures, plans.pictures());

function wire(): void {
  ipcMain.handle(CH.getState, () => state);
  ipcMain.on(CH.command, (e, c: Command) => { if ([panel, settings, rotation, mitigation, chat, clock.win, track.win, figure.win, bubble.win].some((w) => from(e, w))) run(c); });
  ipcMain.on(CH.drag, (e, kind: unknown) => { if (kind === 'move' || kind === 'resize') floats().find((f) => from(e, f.win))?.startDrag(kind); });
  ipcMain.on(CH.drop, (e) => floats().find((f) => from(e, f.win))?.endDrag());
  ipcMain.handle(CH.deskGet, (e) => ([settings, chat, figure.win].some((w) => from(e, w)) ? desk.view() : null));
  ipcMain.handle(CH.chatGet, (e) => ([chat, figure.win].some((w) => from(e, w)) ? desk.chat() : null));
  ipcMain.handle(CH.runsGet, (e) => ([settings, chat].some((w) => from(e, w)) ? desk.runs() : []));
  ipcMain.handle(CH.report, (e, id: unknown) => (from(e, chat) && typeof id === 'string' ? desk.report(id) : null));
  ipcMain.handle(CH.talksList, (e) => (from(e, chat) ? desk.talks.list().catch((x) => { console.error(x); return []; }) : []));
  ipcMain.handle(CH.talksRead, (e, id: unknown, count: unknown) => (from(e, chat) ? desk.talks.read(id, count).catch((x) => { console.error(x); return null; }) : null));
  ipcMain.handle(CH.talksOpen, (e, id: unknown) => (from(e, chat) ? desk.goOn(id) : null));
  ipcMain.on(CH.deskDo, (e, c: DeskCommand) => { if ([settings, chat, figure.win, bubble.win].some((w) => from(e, w))) desk.do(c); });
  ipcMain.on(CH.bubbleShow, (e, b: Bubble) => { if (from(e, figure.win)) bubble.show(b); });
  ipcMain.handle(CH.bubbleGet, (e) => (from(e, bubble.win) ? bubble.view() : null));
  ipcMain.handle(CH.fleetGet, (e) => (from(e, fleet.win) ? fleet.view() : null));
  ipcMain.on(CH.bubbleAreas, (e, a: Rect[]) => { if (from(e, bubble.win) && Array.isArray(a)) bubble.setAreas(a); });
  ipcMain.on(CH.bubbleType, (e, on: unknown) => { if (from(e, bubble.win)) bubble.type(on === true); });
  ipcMain.on(CH.bubbleHold, (e, on: unknown) => { if (from(e, bubble.win)) bubble.hold(on === true); });
  ipcMain.on(CH.bubbleClose, (e) => { if (from(e, bubble.win)) bubble.close(); });
  ipcMain.on(CH.bubbleNext, (e) => { if (from(e, bubble.win)) figure.win?.webContents.send(CH.bubbleNext); });
  ipcMain.handle(CH.trackGet, (e) => (from(e, track.win) ? { file: plans.current(), pictures: plans.pictures() } : null));
  ipcMain.handle(CH.trackSync, moment);
  ipcMain.on(CH.panelClose, (e) => { if (from(e, panel)) hidePanel(); });
  ipcMain.on(CH.panelHeight, (e, px: unknown) => {
    if (!from(e, panel) || typeof px !== 'number' || px < 50 || px > 2000 || px === panelHeight) return;
    panelHeight = Math.round(px);
    putPanel();
  });
  ipcMain.handle(CH.rotationGet, (e) => (from(e, rotation) ? { file: plans.current(), pictures: plans.pictures() } : null));
  ipcMain.on(CH.rotationSave, (e, f: unknown) => { if (from(e, rotation)) planChanged(f); });
  ipcMain.handle(CH.pictureSave, (e, job: unknown, skill: unknown, data: unknown) => { const done = from(e, rotation) && plans.savePicture(job, skill, data); if (done) sendPictures(); return done; });
  ipcMain.handle(CH.pictureClear, (e, job: unknown) => { if (from(e, rotation)) { plans.clearPictures(job); sendPictures(); } });
  ipcMain.handle(CH.mitigationGet, (e) => (from(e, mitigation) ? { file: mitigations.current(), pictures: plans.pictures(), edits: plans.current().edits } : null));
  ipcMain.on(CH.mitigationSave, (e, f: unknown) => {
    if (!from(e, mitigation)) return;
    const last = lastOf(mitigations.save(f));
    if (last !== state.mitigation) set({ mitigation: last });
  });
  ipcMain.handle(CH.logsConnect, async (e, id: unknown, secret: unknown) => {
    if (!from(e, mitigation)) return null;
    const done = await fflogs.connect(id, secret);
    if (done.ok) set({ fflogs: true });
    return done;
  });
  ipcMain.handle(CH.logsRead, (e, address: unknown) => (from(e, mitigation) ? fflogs.read(address) : null));
  ipcMain.handle(CH.logsPull, (e, code: unknown, fight: unknown) => (from(e, mitigation) ? fflogs.pull(code, fight) : null));
  ipcMain.on(CH.selectCancel, (e) => { if (selectors.some((s) => from(e, s.win))) closeSelectors(); });
  ipcMain.on(CH.picked, (e, r: Rect) => {
    const hit = selectors.find((s) => from(e, s.win));
    if (!hit) return;
    closeSelectors();
    const region: Region = { ...r, displayId: hit.display.id, displayWidth: hit.display.bounds.width, displayHeight: hit.display.bounds.height };
    // looking at once shows whether the frame sits right
    set({ region, regionProblem: null, watching: state.watching || !monitoring() });
    syncWatch(true);
  });
  ipcMain.on(CH.watchReading, (e, s: Shown) => { if (from(e, watch)) broadcast(CH.reading, s); });
  ipcMain.on(CH.watchBeat, (e, b: Beat) => { if (from(e, watch)) hearWatcher(b); });
  ipcMain.on(CH.watchMiddle, (e, m: { x: number; y: number }) => { if (from(e, watch) && state.region) { state = { ...state, region: { ...state.region, middle: m } }; remember(); } });
  ipcMain.handle(CH.monitor, () => monitorView());
  ipcMain.on(CH.recordChunk, (e, b: Uint8Array) => { if (from(e, watch)) recorder.add(b); });
  ipcMain.on(CH.recordEvents, (_e, r) => recorder.finish(r));
}

// a fixed plain-letter folder, whatever the program is called or however it is started
app.setPath('userData', join(app.getPath('appData'), 'desktop-tools'));
// opened from the Finder, a program does not get the terminal's PATH, and Claude Code may need Node.js from there
if (process.platform === 'darwin') process.env['PATH'] = [...new Set([...(process.env['PATH'] ?? '').split(':'), '/opt/homebrew/bin', '/usr/local/bin'])].filter(Boolean).join(':');
protocol.registerSchemesAsPrivileged([{ scheme: 'figure', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => openSettings());
  app.on('window-all-closed', () => { /* lives in the tray */ });
  app.on('before-quit', () => { flush(); plans.flush(); mitigations.flush(); desk?.do({ type: 'stop' }); desk?.agenda.stopAll(); desk?.flush(); });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  void app.whenReady().then(() => {
    app.setAppUserModelId('tw.soyofon.desktop-tools');
    if (process.platform === 'darwin') app.dock?.hide();
    // a Mac takes copying, pasting and closing windows from the menu, even where none is shown
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    nativeTheme.themeSource = 'dark';
    const start = load();
    saved = start.saved;
    const fullscreenProblem = saved.hideInFullscreen || process.platform === 'linux' ? prepare() : null;
    desk = new Desk({ desk: (d) => { tellDesk(CH.desk, d); if (figure) followShape(); if (state) bubble?.update(); }, chat: (c) => tellDesk(CH.chat, c), cue, openChat, openPlans: () => openSettings('plans'), openBots: () => openSettings('bots'), runs: (r) => tellDesk(CH.runs, r), news: tellNews, changed: deskChanged, fleet: () => fleet?.update(), window: () => BrowserWindow.getFocusedWindow() ?? settings ?? chat });
    serveFigures();
    updates = new Updates({ version, own: join(app.getPath('userData'), 'updates'), // a Mac asks the user before a program may look into these
      folders: () => (process.platform === 'darwin' ? [] : [app.getPath('downloads'), state.resultFolder]), changed: () => { if (state) set({ update: updates.view }); }, open: () => openSettings('update') });
    state = {
      tools: saved.tools, secretary: saved.secretary, helper: helper(), figureHeight: FIGURE_USUAL, clock: saved.clock, track: saved.track, monitor: saved.monitor, regionProblem: regionProblem(saved.region), trackOffered: process.platform !== 'darwin', oddPath: process.platform === 'darwin' && /[^\x20-\x7e]/.test(app.getPath('exe')), plan: planName(), mitigation: lastOf(mitigations.current()), fflogs: fflogs.connected(), openAtLogin: saved.openAtLogin, hideInFullscreen: saved.hideInFullscreen && !fullscreenProblem, fullscreenProblem,
      resizeMode: saved.resizeMode, region: saved.region, watching: false, recording: null, checks: saved.checks, shortcutsTaken: [],
      resultFolder: join(app.getPath('documents'), '桌面小工具測試'), version, update: updates.view,
    };
    trackSeen = saved.trackSeen;
    head = new Transport(tuneOf(plans.current(), state.track.mode), state.track.lead);
    judge.tolerance = state.monitor.tolerance;
    clock = makeClock(saved.place);
    track = makeTrack(saved.trackPlace);
    const worn = desk.view().figures.find((f) => f.id === desk.settings.figure);
    shape = worn?.shape ? { id: worn.id, ...worn.shape } : null;
    figure = makeFigure(saved.secretaryPlace);
    fleet = makeFleet();
    bubble = makeBubble();
    state.figureHeight = figureNow().frame.height;
    wire();
    tray = new Tray(process.platform === 'win32' ? nativeImage.createFromPath(winIcon) : nativeImage.createFromPath(process.platform === 'darwin' ? menuIcon : trayIcon));
    tray.setToolTip('桌面小工具');
    tray.on('click', togglePanel);
    tray.on('balloon-click', () => { if (noticed) desk.do({ type: 'run.open', id: noticed }); });
    if (process.platform === 'darwin') tray.on('right-click', () => { if (trayMenu) tray?.popUpContextMenu(trayMenu); });
    listen();
    buildMenu();
    clock.apply();
    clock.settle();
    applyFigure();
    if (!state.tools.secretary) desk.rest(); else if (state.secretary.visible) void desk.check();
    desk.begin();
    // a first start shows where things are; later ones, and starting with Windows, stay quiet
    if (start.first && !process.argv.includes('--quiet')) openSettings('clock');
    const settle = () => { displaysChanged(); for (const f of floats()) if (!f.dragging) f.settle(); };
    screen.on('display-removed', settle);
    screen.on('display-added', settle);
    screen.on('display-metrics-changed', settle);
    if (updates.view.fresh || updates.view.problem) openSettings('update');
    updates.watch();
    globalThis.deskShell?.settled();
  });
}
