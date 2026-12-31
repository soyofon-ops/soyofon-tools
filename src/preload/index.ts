import { contextBridge, ipcRenderer } from 'electron';
import { CH } from '../shared/channels';
import type { TalkLine, TalkView } from '../shared/talks';
import type { GcdEvent } from '../shared/gcd';
import type { Beat, MonitorView } from '../shared/monitor';
import type { Chat, Cue, Desk, DeskCommand } from '../shared/secretary';
import type { BubbleView } from '../main/secretary/bubble';
import type { FleetView } from '../main/secretary/fleet';
import type { RunLine } from '../shared/schedule';
import type { Bubble } from '../shared/speaker';
import type { Answer, MitigationFile, Pulled, Report } from '../shared/mitigation/types';
import type { JobEdits, RotationFile } from '../shared/rotation/types';
import type { AppState, Command, MitigationPage, Rect, Region, SettingsPage, WatchReading } from '../shared/types';

export interface WatchConfig { region: Region; sourceId: string }
export interface Moment { t: number; running: boolean; /** The track waits here for a press. */ gate: number | null }
export interface Shown { reading: WatchReading; picture: Uint8Array | null }

function on<T>(channel: string, fn: (value: T) => void): () => void {
  const h = (_: unknown, value: T) => fn(value);
  ipcRenderer.on(channel, h);
  return () => ipcRenderer.removeListener(channel, h);
}

const api = {
  getState: (): Promise<AppState> => ipcRenderer.invoke(CH.getState),
  onState: (fn: (s: AppState) => void) => on(CH.state, fn),
  onMonitor: (fn: (v: MonitorView) => void) => on(CH.monitor, fn),
  getMonitor: (): Promise<MonitorView> => ipcRenderer.invoke(CH.monitor),
  onReading: (fn: (s: Shown | null) => void) => on(CH.reading, fn),
  send: (c: Command) => ipcRenderer.send(CH.command, c),
  onPage: (fn: (page: SettingsPage) => void) => on(CH.page, fn),
  /** For the windows that float: the clock and the track. */
  float: {
    drag: (kind: 'move' | 'resize') => ipcRenderer.send(CH.drag, kind),
    drop: () => ipcRenderer.send(CH.drop),
    onWidth: (fn: (width: number | null) => void) => on(CH.width, fn),
    onHover: (fn: (h: { on: boolean; low: boolean }) => void) => on(CH.hover, fn),
  },
  panel: {
    height: (px: number) => ipcRenderer.send(CH.panelHeight, px),
    close: () => ipcRenderer.send(CH.panelClose),
  },
  track: {
    load: (): Promise<{ file: RotationFile; pictures: Record<string, Record<string, string>> }> => ipcRenderer.invoke(CH.trackGet),
    onFile: (fn: (f: RotationFile) => void) => on(CH.trackFile, fn),
    onPictures: (fn: (p: Record<string, Record<string, string>>) => void) => on(CH.trackPictures, fn),
    /** Where the play head is at this moment. */
    sync: (): Promise<Moment> => ipcRenderer.invoke(CH.trackSync),
    onMoved: (fn: (m: Moment) => void) => on(CH.trackMoved, fn),
  },
  rotation: {
    load: (): Promise<{ file: RotationFile; pictures: Record<string, Record<string, string>> }> => ipcRenderer.invoke(CH.rotationGet),
    save: (f: RotationFile) => ipcRenderer.send(CH.rotationSave, f),
    /** Pictures come as WebP or PNG data addresses and stay on this computer. */
    savePicture: (job: string, skill: string, data: string): Promise<boolean> => ipcRenderer.invoke(CH.pictureSave, job, skill, data),
    clearPictures: (job: string): Promise<void> => ipcRenderer.invoke(CH.pictureClear, job),
    onPage: (fn: (page: 'plan' | 'skills') => void) => on(CH.rotationPage, fn),
  },
  mitigation: {
    /** The pictures and the changed skills are those of the planner. */
    load: (): Promise<{ file: MitigationFile; pictures: Record<string, Record<string, string>>; edits: Record<string, JobEdits> }> => ipcRenderer.invoke(CH.mitigationGet),
    save: (f: MitigationFile) => ipcRenderer.send(CH.mitigationSave, f),
    onPage: (fn: (page: MitigationPage) => void) => on(CH.mitigationPage, fn),
  },
  logs: {
    connect: (id: string, secret: string): Promise<Answer<{ kept: boolean }>> => ipcRenderer.invoke(CH.logsConnect, id, secret),
    read: (address: string): Promise<Answer<Report>> => ipcRenderer.invoke(CH.logsRead, address),
    pull: (code: string, fight: number): Promise<Answer<Pulled>> => ipcRenderer.invoke(CH.logsPull, code, fight),
  },
  talks: {
    list: (): Promise<TalkLine[]> => ipcRenderer.invoke(CH.talksList),
    /** The last `count` parts of one. */
    read: (id: string, count: number): Promise<TalkView | null> => ipcRenderer.invoke(CH.talksRead, id, count),
    /** Goes on with it in a terminal. What comes back is why that did not work. */
    open: (id: string): Promise<string | null> => ipcRenderer.invoke(CH.talksOpen, id),
  },
  desk: {
    load: (): Promise<Desk> => ipcRenderer.invoke(CH.deskGet),
    on: (fn: (d: Desk) => void) => on(CH.desk, fn),
    do: (c: DeskCommand) => ipcRenderer.send(CH.deskDo, c),
    loadChat: (): Promise<Chat> => ipcRenderer.invoke(CH.chatGet),
    onChat: (fn: (c: Chat) => void) => on(CH.chat, fn),
    loadRuns: (): Promise<RunLine[]> => ipcRenderer.invoke(CH.runsGet),
    onRuns: (fn: (r: RunLine[]) => void) => on(CH.runs, fn),
    report: (id: string): Promise<string | null> => ipcRenderer.invoke(CH.report, id),
    onCue: (fn: (c: Cue) => void) => on(CH.cue, fn),
    /** Where the pointer is, seen from the middle of the figure: -1 to 1 inside its window, more outside. */
    onEyes: (fn: (p: { x: number; y: number }) => void) => on(CH.eyes, fn),
  },
  bubble: {
    /** From her window: what stands in the bubble now. */
    show: (b: Bubble) => ipcRenderer.send(CH.bubbleShow, b),
    onNext: (fn: () => void) => on<undefined>(CH.bubbleNext, fn),
    onHold: (fn: (on: boolean) => void) => on(CH.bubbleHold, fn),
    /** Somebody is typing to her: what she said last stays to be read. */
    onStay: (fn: (on: boolean) => void) => on(CH.bubbleStay, fn),
    load: (): Promise<BubbleView | null> => ipcRenderer.invoke(CH.bubbleGet),
    on: (fn: (v: BubbleView | null) => void) => on(CH.bubble, fn),
    /** The places that can be clicked. The mouse goes through everywhere else. */
    areas: (r: Rect[]) => ipcRenderer.send(CH.bubbleAreas, r),
    type: (on: boolean) => ipcRenderer.send(CH.bubbleType, on),
    /** Puts the field to type in away. */
    close: () => ipcRenderer.send(CH.bubbleClose),
    next: () => ipcRenderer.send(CH.bubbleNext),
    hold: (on: boolean) => ipcRenderer.send(CH.bubbleHold, on),
  },
  fleet: {
    load: (): Promise<FleetView | null> => ipcRenderer.invoke(CH.fleetGet),
    on: (fn: (v: FleetView | null) => void) => on(CH.fleet, fn),
  },
  select: {
    picked: (r: Rect) => ipcRenderer.send(CH.picked, r),
    cancel: () => ipcRenderer.send(CH.selectCancel),
  },
  watch: {
    onConfig: (fn: (c: WatchConfig) => void) => on(CH.watchConfig, fn),
    onRecordStart: (fn: () => void) => on<undefined>(CH.recordStart, fn),
    onRecordStop: (fn: () => void) => on<undefined>(CH.recordStop, fn),
    reading: (s: Shown) => ipcRenderer.send(CH.watchReading, s),
    beat: (b: Beat) => ipcRenderer.send(CH.watchBeat, b),
    middle: (m: { x: number; y: number }) => ipcRenderer.send(CH.watchMiddle, m),
    chunk: (b: Uint8Array) => ipcRenderer.send(CH.recordChunk, b),
    finish: (r: { events: GcdEvent[] }) => ipcRenderer.send(CH.recordEvents, r),
  },
};

export type Api = typeof api;
contextBridge.exposeInMainWorld('api', api);
