import { EDGE, TOOLBAR } from './clock-layout';
import { calculate } from './rotation/engine';
import { skillsOf } from './rotation/file';
import { groupsOf } from './rotation/groups';
import { JOBS } from './rotation/jobs';
import type { Hit, RotationFile, SkillId } from './rotation/types';
import type { Rect } from './types';

/** `free` shows only the GCD that the watcher sees, without a plan. */
export type TrackMode = 'plan' | 'practice' | 'free';
export type TrackAction = 'toggle' | 'restart' | 'align' | 'back';

/** One press: large for a GCD, small for an ability and smaller still for a 印, which has only half a second of room. */
export interface Note { id: SkillId; t: number; big: boolean; cast: number; part?: boolean }

/** What scrolls by: the whole plan once, or its loop again and again. */
export interface Tune { notes: Note[]; starts: number[]; length: number; repeats: boolean; hits: Hit[] }

export function tuneOf(file: RotationFile, mode: TrackMode): Tune {
  if (mode === 'free') return { notes: [], starts: [0], length: 0, repeats: false, hits: [] };
  const job = JOBS[file.job]!;
  const plan = file.plans.find((p) => p.id === file.current[job.id])!;
  const skills = skillsOf(job, file.edits[job.id]);
  const { rows } = calculate(plan.steps, plan.gcd, skills, job);
  const part = mode === 'practice' ? rows.slice(plan.loop[0], plan.loop[1] + 1) : rows;
  const from = part[0]!.t;
  // the 印 and their 忍術 are one press for the watcher, so only the first of them can hold the plan
  const heads = new Set(groupsOf(plan.steps, skills).map(([a]) => a));
  return {
    notes: part.flatMap((r) => [{ id: r.as ?? r.id, t: r.t - from, big: true, cast: r.cast, ...(skills[r.id]!.part && !r.as ? { part: true } : {}) }, ...r.abilities.map((a) => ({ id: a.id, t: a.t - from, big: false, cast: 0 }))]),
    starts: part.filter((r, i) => !i || heads.has(r.i)).map((r) => r.t - from),
    length: part.at(-1)!.end - from,
    repeats: mode === 'practice',
    hits: mode === 'plan' ? [...plan.hits].sort((a, b) => a.t - b.t) : [],
  };
}

/** Where in the tune a running time lies: the round (from 0) and the time within it. Before the start the time is negative. */
export function place(tune: Tune, t: number): { round: number; at: number } {
  if (!tune.repeats || t < 0) return { round: 0, at: t };
  // a tiny bit of rounding must not throw a time just before a round's end into the wrong one
  const round = Math.floor(t / tune.length + 1e-9);
  return { round, at: Math.max(0, t - round * tune.length) };
}

/** Notes that come after `from` and up to `to`, on the running time. `key` names one press for good. */
export function notesBetween(tune: Tune, from: number, to: number): (Note & { key: number })[] {
  const out: (Note & { key: number })[] = [];
  const n = tune.notes.length;
  const last = tune.repeats ? Math.max(0, Math.floor(to / tune.length)) : 0;
  for (let round = Math.max(0, place(tune, from).round); round <= last; round++) {
    const add = round * tune.length;
    tune.notes.forEach((x, i) => { if (x.t + add > from && x.t + add <= to) out.push({ ...x, t: x.t + add, key: round * n + i }); });
  }
  return out;
}

/**
 * The play head. Times are seconds on the plan, `now` is any clock in milliseconds that never jumps.
 * It keeps the moment it started instead of adding up steps, so it cannot drift.
 */
export class Transport {
  private held: number | null;
  private origin = 0;
  private tune: Tune;
  lead: number;
  /** Wait at every GCD until it is pressed. */
  private follow = false;
  /** Where it waits next, on the running time. */
  private stop: number | null = 0;
  constructor(tune: Tune, lead: number) { this.tune = tune; this.lead = lead; this.held = -lead; }

  get running(): boolean { return this.held === null; }
  /** The time it will not pass without a press. */
  get gate(): number | null { return this.follow ? this.stop : null; }
  time(now: number): number { return this.held ?? Math.min((now - this.origin) / 1000, this.gate ?? Infinity); }
  private go(t: number, now: number): void {
    if (this.held === null) this.origin = now - t * 1000; else this.held = t;
    this.stop = this.after(t);
  }
  /** The first GCD later than t. */
  private after(t: number): number | null {
    if (t < 0) return 0;
    const { round, at } = place(this.tune, t);
    const { starts, length, repeats } = this.tune;
    const next = starts.find((s) => s > at + 1e-6);
    return next !== undefined ? round * length + next : repeats ? (round + 1) * length : null;
  }
  setFollow(on: boolean, now: number): void {
    if (on === this.follow) return;
    const t = this.time(now);
    this.follow = on;
    // from a stop it goes on from where it waited, not from where it would have been
    if (this.held === null) this.origin = now - t * 1000;
    this.stop = t <= 0 ? 0 : this.after(t);
  }

  /** A GCD was pressed in the game at the moment `at`. The first one also starts a plan that stands ready. */
  pressed(at: number, now: number): void {
    if (!this.follow) return;
    const t = this.time(now);
    if (this.held !== null && t > 0) return;
    this.held = null;
    let to = 0;
    if (t > 0) {
      const { round, at: inside } = place(this.tune, t);
      const { starts, length } = this.tune;
      const i = Math.max(0, starts.findLastIndex((s) => s <= inside + 1e-6));
      const next = this.after(round * length + starts[i]!);
      const waiting = this.stop !== null && Math.abs(t - this.stop) < 1e-6;
      // a press soon after a start is that start again, which was only taken for passed; the later part leads to the next
      const share = next === null ? 0 : (inside - starts[i]!) / (next - round * length - starts[i]!);
      to = waiting ? this.stop! : next !== null && share > 0.4 ? next : round * length + starts[i]!;
      if (next === null && share === 0 && !waiting) return;
    }
    this.go(to, now);
    this.origin = Math.min(now, at) - to * 1000;
  }

  /** Another plan, or the same one after an edit. */
  load(tune: Tune, now: number): void {
    const change = tune.repeats !== this.tune.repeats || !tune.length || !this.tune.length;
    const t = this.time(now);
    this.tune = tune;
    this.stop = t <= 0 ? 0 : this.after(t - 1e-3);
    if (change) this.reset();
    else if (!tune.repeats && this.time(now) > tune.length) this.reset();
  }
  /** Stopped at the countdown. */
  reset(): void { this.held = -this.lead; this.stop = 0; }

  toggle(now: number): void {
    if (this.held === null) this.held = this.time(now);
    // a plan without notes has nothing to play
    else if (this.tune.length > 0) { this.origin = now - this.held * 1000; this.held = null; }
  }
  /** From the countdown again, running. */
  restart(now: number): void { if (this.tune.length <= 0) return; this.held = null; this.origin = now + this.lead * 1000; this.stop = 0; }

  /**
   * The GCD was pressed just now, so its start has to be here. That is the one going by, because one is mostly late;
   * only close to its end is it the next one, pressed a little early.
   */
  align(now: number): void {
    const t = this.time(now);
    const { round, at } = place(this.tune, t);
    const { starts, length, repeats } = this.tune;
    const base = round * length;
    if (at < 0) { this.go(0, now); return; }
    let i = starts.findLastIndex((s) => s <= at + 1e-9);
    if (i < 0) i = 0;
    const next = starts[i + 1] ?? (repeats ? length : null);
    const end = next ?? length;
    this.go(base + (next !== null && next - at <= 0.25 * (end - starts[i]!) ? next : starts[i]!), now);
  }
  /** One GCD was lost: go back by one and stay as far into it. */
  back(now: number): void {
    const t = this.time(now);
    const { round, at } = place(this.tune, t);
    const { starts, length } = this.tune;
    const i = starts.findLastIndex((s) => s <= at + 1e-9);
    if (i < 0 || (i === 0 && round === 0)) { this.go(Math.min(t, 0), now); return; }
    this.go(t - (i === 0 ? length - starts.at(-1)! : starts[i]! - starts[i - 1]!), now);
  }
  /** Where it would be without waiting for presses: the time that really passed since the last one. */
  reach(now: number): number { return this.held ?? (now - this.origin) / 1000; }
  /** Seconds since the end of a plan that plays once. */
  over(now: number): number { return this.tune.repeats || !this.tune.length ? 0 : Math.max(0, this.time(now) - this.tune.length); }
}

// ---- size

export const TRACK_MIN = 420;
export const TRACK_MAX = 1800;
/** Pixels a second at speed 1.0 and full size. */
const PACE = 84;

export interface TrackLayout {
  /** The lanes with their heading, inside the window. */
  track: Rect;
  frame: Rect;
  window: { width: number; height: number };
  gcd: number; ability: number; lane: number; heading: number; boss: number;
  /** Middle of the box where a note has to be pressed, from the left edge of the track. */
  hit: number;
  /** Pixels a second at speed 1.0. */
  pace: number;
}

/** Wider means seeing further ahead, and larger pictures too, but less than in proportion. */
export function trackLayout(width: number, boss: boolean): TrackLayout {
  const w = Math.round(Math.min(TRACK_MAX, Math.max(TRACK_MIN, width)));
  const k = Math.min(1.6, 0.77 + ((w - 410) * 0.23) / 390);
  const lane = Math.round(86 * k);
  const heading = Math.round(48 * k);
  const row = boss ? Math.round(40 * k) : 0;
  const height = heading + row + lane;
  const frame: Rect = { x: EDGE, y: TOOLBAR, width: w + 14, height: height + 24 };
  return {
    track: { x: EDGE + 7, y: TOOLBAR + 12, width: w, height }, frame,
    window: { width: frame.width + 2 * EDGE, height: TOOLBAR + frame.height + EDGE },
    gcd: Math.round(62 * k), ability: Math.round(40 * k), lane, heading, boss: row, hit: Math.round(112 * k * (w < 600 ? 0.86 : 1)), pace: PACE * k,
  };
}

export const trackWidthOf = (windowWidth: number): number => Math.round(windowWidth - 14 - 2 * EDGE);
export const pulledTrack = (start: number, dx: number): number => trackLayout(start + dx, false).track.width;
