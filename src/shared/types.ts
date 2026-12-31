import type { UpdateView } from './update';

export interface Rect { x: number; y: number; width: number; height: number }

/** Part of one display, in that display's own logical pixels. */
export interface Region extends Rect {
  displayId: number; displayWidth: number; displayHeight: number;
  /** Middle of the icon in the picture that is read, once it is known. */
  middle?: { x: number; y: number };
}

export type Theme = 'light' | 'wing' | 'sword';
export type ResizeMode = 'live' | 'stretch';
export type Verdict = 'pass' | 'fail' | null;
export type ToolId = 'clock' | 'secretary' | 'ff14';
/** Which tools are used at all. One that is not has no window, no shortcut and no place in the menus, but keeps its settings. */
export type Tools = Record<ToolId, boolean>;
export type SettingsPage = 'general' | 'tools' | 'update' | 'clock' | 'clockGame' | 'clockWindow' | 'secretary' | 'bots' | 'plans' | 'figure' | 'figureWindow' | 'link' | 'ff14' | 'track' | 'monitor' | 'record';
/** `home` picks a level, `connect` asks for the key of FFLogs. */
export type MitigationPage = 'home' | 'connect';
export type CheckId = 'resize' | 'lock' | 'top' | 'watch';

export interface GameClock {
  name: string;
  /** Game minutes per real minute. */
  rate: number;
  /** Game minutes added to (real minutes since 1970 x rate). */
  offset: number;
}

export interface ClockSettings {
  visible: boolean;
  pinned: boolean;
  locked: boolean;
  theme: Theme;
  seconds: boolean;
  date: boolean;
  gameTime: boolean;
  darkText: boolean;
  /** 30 to 100 */
  opacity: number;
  game: GameClock;
}

export interface TrackSettings {
  visible: boolean;
  locked: boolean;
  mode: 'plan' | 'practice' | 'free';
  /** How fast it scrolls, 0.5 to 2. */
  speed: number;
  /** Countdown before the first GCD, in whole seconds. */
  lead: number;
  darkText: boolean;
  /** 30 to 100 */
  opacity: number;
  keys: Record<TrackKey, string>;
}
export interface MonitorSettings {
  on: boolean;
  /** Seconds after which a GCD counts as late. */
  tolerance: number;
  red: boolean;
  shake: boolean;
  sound: boolean;
  /** The track waits at each GCD until it is pressed. */
  follow: boolean;
}
export type BubbleStyle = 'glass' | 'game';

/** The window with the secretary in it. Who she is and what she says is kept apart from this. */
export interface FigureWindow {
  visible: boolean;
  pinned: boolean;
  /** She stays where she is and keeps her size, but can still be clicked. */
  locked: boolean;
  /** The mouse goes through her to what is behind. */
  through: boolean;
  /** 30 to 100 */
  opacity: number;
  /** Shows what she says in a bubble beside her. */
  words: boolean;
  /** Shows the helpers at work as small saucers over her. */
  ufos: boolean;
  /** A soft sound when it is time for a reminder. */
  chime: boolean;
  bubble: BubbleStyle;
  /** A click on her opens the bubble to type in. */
  tap: boolean;
  /** And so does this shortcut, from anywhere. */
  key: string;
}
export type TrackKey = 'toggle' | 'restart' | 'align' | 'back';

export interface AppState {
  tools: Tools;
  clock: ClockSettings;
  track: TrackSettings;
  monitor: MonitorSettings;
  secretary: FigureWindow;
  /** How tall she stands on the screen, in pixels. */
  figureHeight: number;
  /** For the panel: what she is called and whether she is at work. */
  helper: { name: string; busy: boolean };
  /** Why the framed icon cannot be watched, or null. */
  regionProblem: string | null;
  /** The track floats over the game, which is only on Windows. */
  trackOffered: boolean; /** a Mac program under a path with Chinese in it, which gets no WebGL */ oddPath: boolean;
  /** What the track plays: the plan open in the planner. */
  plan: { job: string; name: string };
  /** The mitigation timeline that was open last, in words. */
  mitigation: string | null;
  /** There is a key for FFLogs. */
  fflogs: boolean;
  openAtLogin: boolean;
  hideInFullscreen: boolean;
  /** Why hiding in full screen does not work here, or null when it does. */
  fullscreenProblem: string | null;
  resizeMode: ResizeMode;
  region: Region | null;
  watching: boolean;
  recording: { startedAt: number } | null;
  checks: Record<CheckId, Verdict>;
  /** Shortcuts another program already holds. */
  shortcutsTaken: string[];
  resultFolder: string;
  version: string;
  update: UpdateView;
}

export type Command =
  | { type: 'tool.set'; id: ToolId; on: boolean }
  | { type: 'clock.set'; patch: Partial<ClockSettings> }
  | { type: 'clock.reset' }
  | { type: 'track.set'; patch: Partial<TrackSettings> }
  | { type: 'track.do'; action: TrackKey }
  | { type: 'track.reset' }
  | { type: 'secretary.set'; patch: Partial<FigureWindow> }
  | { type: 'secretary.reset' }
  | { type: 'secretary.height'; value: number }
  | { type: 'secretary.talk' }
  /** The bubble to type in, beside her. */
  | { type: 'secretary.speak' }
  | { type: 'monitor.set'; patch: Partial<MonitorSettings> }
  | { type: 'monitor.clear' }
  /** While a new shortcut is being typed, the present ones must not swallow it. */
  | { type: 'keys.pause'; value: boolean }
  | { type: 'app.set'; patch: Partial<Pick<AppState, 'openAtLogin' | 'hideInFullscreen' | 'resizeMode'>> }
  | { type: 'settings.open'; page?: SettingsPage }
  | { type: 'rotation.open'; page?: 'plan' | 'skills' }
  | { type: 'mitigation.open'; page?: MitigationPage }
  /** The page of FFLogs where a key is made. */
  | { type: 'fflogs.page' }
  | { type: 'fflogs.forget' }
  | { type: 'quit' }
  | { type: 'region.pick' }
  | { type: 'watch.set'; value: boolean }
  | { type: 'record.set'; value: boolean }
  | { type: 'check.set'; id: CheckId; value: Verdict }
  | { type: 'folder.open' }
  | { type: 'update.look' } | { type: 'update.pick' } | { type: 'update.install' };

export type GcdState = 'searching' | 'spinning' | 'ready';

/** What the watcher sees right now. */
export interface WatchReading {
  state: GcdState;
  /** 0 to 1, share of the sweep that is done. */
  progress: number;
  /** Seconds since the icon became ready, while it stays ready. */
  idle: number;
  fps: number;
  /** Length of the last finished GCD, in seconds. */
  lastGcd: number | null;
  /** False when something else is where the icon was. */
  visible?: boolean;
  /** Cooldowns seen since watching began, and the ones that were followed too late. */
  count: number;
  slow: { at: number; late: number }[];
  error?: string;
}
