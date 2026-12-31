import { FF14 } from './game-time';
import { MAX_WIDTH, MIN_WIDTH } from './clock-layout';
import { FIGURE_HIGH, FIGURE_USUAL } from './figure-layout';
import { cleanKey, cleanKeys } from './keys';
import { TRACK_MAX, TRACK_MIN } from './track';
import type { CheckId, ClockSettings, FigureWindow, MonitorSettings, Region, ResizeMode, ToolId, Tools, TrackSettings, Verdict } from './types';

export interface Saved {
  tools: Tools;
  clock: ClockSettings;
  /** Top-left corner of the clock's window and the width of the clock itself. */
  place: { x: number; y: number; width: number } | null;
  track: TrackSettings;
  trackPlace: { x: number; y: number; width: number } | null;
  monitor: MonitorSettings;
  secretary: FigureWindow;
  secretaryPlace: { x: number; y: number; width: number } | null;
  /** The track was explained once. */
  trackSeen: boolean;
  openAtLogin: boolean;
  hideInFullscreen: boolean;
  resizeMode: ResizeMode;
  region: Region | null;
  checks: Record<CheckId, Verdict>;
}

export const DEFAULTS: Saved = {
  tools: { clock: true, secretary: true, ff14: true },
  clock: { visible: true, pinned: true, locked: false, theme: 'light', seconds: true, date: true, gameTime: true, darkText: false, opacity: 100, game: FF14 },
  place: null,
  track: {
    visible: false, locked: false, mode: 'plan', speed: 1, lead: 5, darkText: false, opacity: 90,
    keys: { toggle: 'Control+Alt+S', restart: 'Control+Alt+F', align: 'Control+Alt+A', back: 'Control+Alt+D' },
  },
  trackPlace: null,
  monitor: { on: false, tolerance: 0.15, red: true, shake: true, sound: false, follow: true },
  secretary: { visible: false, pinned: true, locked: false, through: false, opacity: 100, words: true, ufos: true, chime: true, bubble: 'glass', tap: true, key: 'Control+Alt+C' },
  secretaryPlace: null,
  trackSeen: false,
  openAtLogin: false,
  hideInFullscreen: false,
  resizeMode: 'live',
  region: null,
  checks: { resize: null, lock: null, top: null, watch: null },
};

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const num = (v: unknown, d: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const one = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);

function cleanRegion(r: Raw): Region {
  const m = obj(r['middle']);
  const { middle: _, ...rest } = r as unknown as Region;
  return typeof m['x'] === 'number' && typeof m['y'] === 'number' ? { ...rest, middle: { x: num(m['x'], 24, 0, 48), y: num(m['y'], 24, 0, 48) } } : rest;
}

/** Files from before 0.14.7 say nothing about it: everything was there. */
export function cleanTools(v: unknown, d: Tools = DEFAULTS.tools): Tools {
  const t = obj(v);
  return { clock: flag(t['clock'], d.clock), secretary: flag(t['secretary'], d.secretary), ff14: flag(t['ff14'], d.ff14) };
}

/** The tool a command belongs to, or null for those of the program itself. */
export function toolOf(command: string): ToolId | null {
  const [kind] = command.split('.');
  if (kind === 'clock' || kind === 'secretary') return kind;
  return ['track', 'rotation', 'mitigation', 'fflogs', 'monitor', 'region', 'watch', 'record'].includes(kind!) ? 'ff14' : null;
}

export function cleanClock(v: unknown, d: ClockSettings = DEFAULTS.clock): ClockSettings {
  const c = obj(v);
  const g = obj(c['game']);
  return {
    visible: flag(c['visible'], d.visible),
    pinned: flag(c['pinned'], d.pinned),
    locked: flag(c['locked'], d.locked),
    theme: one(c['theme'], ['light', 'wing', 'sword'], d.theme),
    seconds: flag(c['seconds'], d.seconds),
    date: flag(c['date'], d.date),
    gameTime: flag(c['gameTime'], d.gameTime),
    darkText: flag(c['darkText'], d.darkText),
    opacity: num(c['opacity'], d.opacity, 30, 100),
    game: {
      name: typeof g['name'] === 'string' ? [...g['name']].slice(0, 4).join('') : d.game.name,
      rate: num(g['rate'], d.game.rate, 0, 1440),
      offset: num(g['offset'], d.game.offset, -1440, 1440),
    },
  };
}

export function cleanTrack(v: unknown, d: TrackSettings = DEFAULTS.track): TrackSettings {
  const t = obj(v);
  return {
    visible: flag(t['visible'], d.visible),
    locked: flag(t['locked'], d.locked),
    mode: one(t['mode'], ['plan', 'practice', 'free'], d.mode),
    speed: Math.round(num(t['speed'], d.speed, 0.5, 2) * 10) / 10,
    lead: Math.round(num(t['lead'], d.lead, 0, 30)),
    darkText: flag(t['darkText'], d.darkText),
    opacity: num(t['opacity'], d.opacity, 30, 100),
    keys: cleanKeys(t['keys'], d.keys),
  };
}

export function cleanMonitor(v: unknown, d: MonitorSettings = DEFAULTS.monitor): MonitorSettings {
  const m = obj(v);
  return {
    on: flag(m['on'], d.on),
    tolerance: Math.round(num(m['tolerance'], d.tolerance, 0.05, 1) * 100) / 100,
    red: flag(m['red'], d.red),
    shake: flag(m['shake'], d.shake),
    sound: flag(m['sound'], d.sound),
    follow: flag(m['follow'], d.follow),
  };
}

export function cleanFigureWindow(v: unknown, d: FigureWindow = DEFAULTS.secretary): FigureWindow {
  const f = obj(v);
  return { visible: flag(f['visible'], d.visible), pinned: flag(f['pinned'], d.pinned), locked: flag(f['locked'], d.locked),
    // up to 0.8.0 locking did both
    through: flag(f['through'], f['locked'] === true || d.through), opacity: num(f['opacity'], d.opacity, 30, 100), words: flag(f['words'], d.words), ufos: flag(f['ufos'], d.ufos), chime: flag(f['chime'], d.chime), bubble: one(f['bubble'], ['glass', 'game'], d.bubble),
    tap: flag(f['tap'], d.tap), key: cleanKey(f['key'], d.key) };
}

/** Whatever is in the file, the program gets settings it can use. */
export function clean(v: unknown): Saved {
  const s = obj(v);
  const p = obj(s['place']);
  const r = obj(s['region']);
  const checks = obj(s['checks']);
  const whole = (o: Raw, keys: string[]) => keys.every((k) => typeof o[k] === 'number' && Number.isFinite(o[k]));
  const corner = (q: Raw, usual: number, min: number, max: number) => (whole(q, ['x', 'y', 'width']) ? { x: Math.round(q['x'] as number), y: Math.round(q['y'] as number), width: num(q['width'], usual, min, max) } : null);
  const verdict = (id: CheckId): Verdict => (checks[id] === 'pass' || checks[id] === 'fail' ? checks[id] : null);
  return {
    tools: cleanTools(s['tools']),
    clock: cleanClock(s['clock']),
    place: corner(p, 480, MIN_WIDTH, MAX_WIDTH),
    // it never opens by itself: floating over a game is always the player's own choice
    track: { ...cleanTrack(s['track']), visible: false },
    trackPlace: corner(obj(s['trackPlace']), 800, TRACK_MIN, TRACK_MAX),
    monitor: cleanMonitor(s['monitor']),
    secretary: cleanFigureWindow(s['secretary']),
    secretaryPlace: corner(obj(s['secretaryPlace']), FIGURE_USUAL, 40, 4 * FIGURE_HIGH),
    trackSeen: flag(s['trackSeen'], false),
    openAtLogin: flag(s['openAtLogin'], DEFAULTS.openAtLogin),
    hideInFullscreen: flag(s['hideInFullscreen'], DEFAULTS.hideInFullscreen),
    resizeMode: one(s['resizeMode'], ['live', 'stretch'], DEFAULTS.resizeMode),
    region: whole(r, ['x', 'y', 'width', 'height', 'displayId', 'displayWidth', 'displayHeight']) ? cleanRegion(r) : null,
    checks: { resize: verdict('resize'), lock: verdict('lock'), top: verdict('top'), watch: verdict('watch') },
  };
}
