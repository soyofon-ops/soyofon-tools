/*
 * Reads a cooldown sweep from pictures of one FF14 hotbar icon.
 *
 * While the cooldown runs, the game draws two thin white lines from the middle of the icon: one that
 * stays at 12 o'clock and one that turns with the time. The first is there exactly as long as the
 * cooldown is, the second tells when it will end. Lines are looked for as "brighter than both sides",
 * because the icon itself keeps changing: it goes dark while casting, and every key press covers it
 * with a white frame and a growing circle.
 */

/** Side of the picture the icon is scaled to before it is read. */
export const SIZE = 48;
const ANGLES = 180;
const RADII = 16;
const FIRST_RADIUS = 5;
/** Half the width looked at across a line. */
const ACROSS = 2.2;
/** A line this much brighter than both sides counts as the 12 o'clock line. Icon drawings stay below 4. */
const LINE = 10;
const HAND = 2.2;
/** The turning line starts to show this share of the way in. */
const LAG = 0.04;
/** The shortest GCD is 1 s, before the changed spells of a sage; the longest is 6 s, for one spell of a pictomancer. */
const SHORTEST = 0.9;
const LENGTHS = 266;
const LONGEST = 6.3;
const STEP = 0.02;

export interface GcdEvent { type: 'start' | 'ready'; /** Seconds, on the clock of the pictures. */ at: number }
export type TrackerState = 'searching' | 'spinning' | 'ready';

/** RGBA pixels of a SIZE x SIZE picture to brightness, 0 to 255. Recordings keep exactly these bytes. */
export function toGray(rgba: ArrayLike<number>): Uint8Array {
  const g = new Uint8Array(SIZE * SIZE);
  for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = Math.round(0.299 * rgba[p]! + 0.587 * rgba[p + 1]! + 0.114 * rgba[p + 2]!);
  return g;
}

function at(g: ArrayLike<number>, x: number, y: number): number {
  const cx = Math.min(SIZE - 1.001, Math.max(0, x));
  const cy = Math.min(SIZE - 1.001, Math.max(0, y));
  const i = Math.floor(cx);
  const j = Math.floor(cy);
  const u = cx - i;
  const v = cy - j;
  const p = j * SIZE + i;
  return (g[p]! * (1 - u) + g[p + 1]! * u) * (1 - v) + (g[p + SIZE]! * (1 - u) + g[p + SIZE + 1]! * u) * v;
}

/** How clearly a bright line runs from the centre at this angle (share of a turn, clockwise from the top). */
export function line(g: ArrayLike<number>, x: number, y: number, turn: number, step = 1, across = ACROSS): number {
  const dx = Math.sin(turn * 2 * Math.PI);
  const dy = -Math.cos(turn * 2 * Math.PI);
  let sum = 0;
  let n = 0;
  for (let r = 0; r < RADII; r += step, n++) {
    const px = x + (FIRST_RADIUS + r) * dx;
    const py = y + (FIRST_RADIUS + r) * dy;
    const side = Math.max(at(g, px - across * dy, py + across * dx), at(g, px + across * dy, py - across * dx));
    sum += Math.min(25, Math.max(-25, at(g, px, py) - side));
  }
  return sum / n;
}

const TOP = [-4, -2, 0, 2, 4].map((d) => d / 360);
const topLine = (g: ArrayLike<number>, x: number, y: number, across = ACROSS): number => Math.max(...TOP.map((a) => line(g, x, y, a, 1, across)));

/**
 * Nobody frames an icon to the pixel, so its middle is worked out while the first cooldown runs:
 * left to right from the 12 o'clock line, up and down by which height follows the turning line best.
 */
class CentreFinder {
  private readonly sums = new Float64Array(29);
  private seen = 0;
  private x: number | null = null;
  private tries: GcdTracker[] = [];
  private since: number | null = null;
  private idle = false;
  /** When the cooldown now running began, if its beginning was seen. */
  private from: number | null = null;

  /** The tracker that fits, right after the end of the first whole cooldown, else null. */
  push(g: ArrayLike<number>, t: number): GcdTracker | null {
    if (this.x === null) {
      const v = Array.from(this.sums, (_, i) => line(g, 17 + i / 2, SIZE / 2, 0));
      if (Math.max(...v) < LINE) { this.idle = true; this.from = null; return null; }
      if (this.idle) this.from ??= t;
      v.forEach((n, i) => { this.sums[i]! += Math.max(0, n); });
      if (++this.seen < 30) return null;
      const best = Math.max(...this.sums);
      let sum = 0;
      let weight = 0;
      this.sums.forEach((n, i) => { if (n > 0.85 * best) { sum += n * (17 + i / 2); weight += n; } });
      this.x = sum / weight;
      this.tries = Array.from({ length: 13 }, (_, i) => new GcdTracker({ x: this.x!, y: 18 + i }, this.from));
      return null;
    }
    let best: GcdTracker | null = null;
    for (const k of this.tries) {
      const { events } = k.push(g, t);
      if (events.some((e) => e.type === 'ready') && k.state === 'ready' && k.clarity >= HAND && k.lastGcd! > 1.2 && k.clarity > (best?.clarity ?? 0)) best = k;
    }
    // a wrong height can end on the same picture, but follows the line less well than the right one
    if (best && best.clarity >= 0.95 * Math.max(...this.tries.map((k) => k.clarity))) return best;
    this.since ??= t;
    if (t - this.since > 20) { this.sums.fill(0); this.seen = 0; this.x = null; this.since = null; this.idle = false; this.from = null; }
    return null;
  }
}

export class GcdTracker {
  state: TrackerState = 'searching';
  /** Length of the last whole cooldown. */
  lastGcd: number | null = null;
  readyAt: number | null = null;
  private centre: { x: number; y: number } | null;
  private finder = new CentreFinder();
  private startAt = 0;
  private now = 0;
  /** True at first, so a cooldown that is already running is left out. */
  private wasOn = true;
  private onSince = 0;
  private offSince: number | null = null;
  private onFrames = 0;
  private calmBefore = false;
  /** For every length a cooldown could have: how well the turning line has fitted so far. */
  private fit = new Float64Array(LENGTHS);
  private fitted = 0;
  /** The running cooldown was first seen in the middle, so its beginning and length say nothing. */
  private partial = false;

  constructor(centre: { x: number; y: number } | null = null, startedAt: number | null = null) {
    this.centre = centre;
    if (startedAt !== null) this.begin(startedAt, []);
  }
  get middle(): { x: number; y: number } | null { return this.centre; }
  /** How well the turning line of this or the last cooldown was followed. */
  get clarity(): number { return this.fitted ? Math.max(...this.fit) / this.fitted : 0; }

  /** The 12 o'clock line is there on the last picture. */
  get turning(): boolean { return this.wasOn && !!this.centre; }

  /** When the running cooldown will be over, as far as it can be told. */
  get endsAt(): number | null {
    if (this.state !== 'spinning' || this.partial) return null;
    const l = this.length(this.now - this.startAt) ?? this.lastGcd;
    return l === null ? null : this.startAt + l;
  }

  /** Length of the running cooldown, once the turning line is clear enough to tell. */
  private length(elapsed: number): number | null {
    let best = 0;
    for (let i = 1; i < LENGTHS; i++) if (this.fit[i]! > this.fit[best]!) best = i;
    const l = SHORTEST + best * STEP;
    return this.fitted >= 8 && elapsed > 0.25 * l && this.fit[best]! / this.fitted >= HAND ? l : null;
  }

  private begin(at: number, events: GcdEvent[], partial = false): void {
    this.state = 'spinning';
    this.partial = partial;
    this.startAt = at;
    this.readyAt = null;
    this.offSince = null;
    this.fit.fill(0);
    this.fitted = 0;
    if (!partial) events.push({ type: 'start', at });
  }

  private finish(at: number, events: GcdEvent[]): void {
    this.state = 'ready';
    if (!this.partial) this.lastGcd = at - this.startAt;
    this.readyAt = at;
    events.push({ type: 'ready', at });
  }

  /** `calm`: a still picture stood here just before, so a cooldown that appears now has only begun. */
  push(gray: ArrayLike<number>, t: number, calm = true): { state: TrackerState; progress: number; events: GcdEvent[] } {
    const events: GcdEvent[] = [];
    this.now = t;
    if (!this.centre) {
      const found = this.finder.push(gray, t);
      if (found) Object.assign(this, { centre: found.centre, state: found.state, lastGcd: found.lastGcd, readyAt: found.readyAt, wasOn: found.wasOn });
      return { state: this.state, progress: found ? 1 : 0, events };
    }
    const { x, y } = this.centre;
    let on = topLine(gray, x, y) >= LINE;
    if (!on && this.state === 'spinning') {
      // close to its ends the turning line lies right beside the other one, so compare with what is nearer
      const done = (t - this.startAt) / (this.length(t - this.startAt) ?? this.lastGcd ?? 2.5);
      if (done < 0.15 || done > 0.85) on = topLine(gray, x, y, 1.3) >= LINE;
    }
    if (on && !this.wasOn) { this.onSince = t; this.onFrames = 0; }
    if (on) this.onFrames++;
    this.wasOn = on;

    if (this.state === 'spinning') {
      const elapsed = t - this.startAt;
      const around = on ? Array.from({ length: ANGLES + 1 }, (_, a) => Math.min(15, Math.max(-5, line(gray, x, y, a / ANGLES)))) : [];
      for (let i = 0; on && i < LENGTHS; i++) {
        const l = SHORTEST + i * STEP;
        const turn = (elapsed / l - LAG) / (1 - LAG);
        // past its end a length can no longer be right, so it stops collecting
        if (turn <= 0.06 || turn >= 0.97) continue;
        const a = Math.floor(turn * ANGLES);
        const part = turn * ANGLES - a;
        this.fit[i]! += around[a]! * (1 - part) + around[a + 1]! * part;
      }
      if (on && elapsed > 0.12) this.fitted++;
      const l = this.length(elapsed);
      const late = elapsed / (l ?? this.lastGcd ?? 2.5);
      if (!on) {
        this.offSince ??= t;
        if (this.partial ? t - this.offSince > 0.03 : late > 0.9) this.finish(this.offSince, events);
        // gone in the middle of a turn: the bar was hidden or covered
        else if (t - this.offSince > 0.4) this.state = 'searching';
      } else {
        this.offSince = null;
        // the next one was queued and no picture shows the moment between the two; wait a little to be sure
        if (l && !this.partial && elapsed > l + 0.25) {
          const end = this.startAt + l;
          this.finish(end, events);
          this.begin(end, events);
        } else if (elapsed > LONGEST) this.state = 'searching';
      }
    } else if (on && this.onFrames === 2) this.begin(this.onSince, events, this.state === 'searching' && !this.calmBefore);
    if (!on) this.calmBefore = calm;

    const l = this.length(t - this.startAt) ?? this.lastGcd ?? 2.5;
    return { state: this.state, progress: this.state === 'spinning' ? Math.min(1, (t - this.startAt) / l) : this.state === 'ready' ? 1 : 0, events };
  }
}
