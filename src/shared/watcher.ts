import { GcdTracker, SIZE, type GcdEvent, type TrackerState } from './gcd.ts';

/** What the icon looks like while no cooldown runs on it. */
type Look = 'lit' | 'dark' | 'covered';

const INSET = 6;
const SIDE = SIZE - 2 * INSET;
/** Two pictures this alike show the same drawing, however bright each is. */
const SAME = 0.75;
/** Below this share of its full brightness the icon cannot be used: casting, out of reach, dead. */
const DIM = 0.85;

interface Drawing { shape: Float32Array; mean: number }

function study(g: ArrayLike<number>): Drawing & { contrast: number } {
  const shape = new Float32Array(SIDE * SIDE);
  let mean = 0;
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) mean += shape[y * SIDE + x] = g[(y + INSET) * SIZE + x + INSET]!;
  mean /= shape.length;
  let power = 0;
  for (let i = 0; i < shape.length; i++) { shape[i]! -= mean; power += shape[i]! ** 2; }
  const size = Math.sqrt(power) || 1;
  for (let i = 0; i < shape.length; i++) shape[i]! /= size;
  return { shape, mean, contrast: size / SIDE };
}
const alike = (a: Drawing, b: Drawing) => { let s = 0; for (let i = 0; i < a.shape.length; i++) s += a.shape[i]! * b.shape[i]!; return s; };

/**
 * Knows the icon's own drawing, so it can tell "ready and usable" from "dark" and from "something else is there".
 * It learns the drawing by itself: what stands still right after a cooldown, or right before the next press.
 */
class IconLook {
  private known: Drawing[] = [];
  private last: Drawing | null = null;
  private stillFrom = 0;
  private strangeFrom: number | null = null;
  private candidate: Drawing | null = null;
  /** How long the same picture with something on it has been standing still. */
  private still = 0;
  /** The same, but only for the icon's own drawing. */
  private own = 0;
  /** The icon stood here just now, as far as it is known. */
  get calm(): boolean { return (this.known.length ? this.own : this.still) > 0.3; }

  look(g: ArrayLike<number>, t: number, afterCooldown: boolean): Look | null {
    const now = study(g);
    // the glow of a key press fades through every brightness, also that of a usable icon
    const fading = !!this.last && Math.abs(now.mean - this.last.mean) > 3;
    if (!this.last || Math.abs(now.mean - this.last.mean) > 5 || alike(now, this.last) < 0.97) this.stillFrom = t;
    this.last = now;
    this.still = now.contrast > 8 ? t - this.stillFrom : 0;

    let best: Drawing | null = null;
    let score = SAME;
    for (const k of this.known) { const a = alike(k, now); if (a > score) { score = a; best = k; } }
    if (best) {
      this.strangeFrom = null;
      this.candidate = null;
      // it was first seen dark: the brighter one is the usable one
      if (now.mean > best.mean * 1.15) {
        // or a key press is glowing over it
        if (this.still < 0.15) return null;
        best.mean = now.mean;
        best.shape = now.shape;
      }
      this.own = this.still;
      if (fading || now.mean > best.mean * 1.06) return null;
      return now.mean > best.mean * DIM ? 'lit' : 'dark';
    }
    this.own = 0;
    if (this.still > 0.2) {
      if (!this.known.length && afterCooldown) { this.known.push(now); return 'lit'; }
      this.candidate = now;
    }
    this.strangeFrom ??= t;
    // a key press or the flash at the end of a cooldown hides the drawing for a moment
    return this.known.length && t - this.strangeFrom > 0.8 ? 'covered' : null;
  }
  /** The next press came: what was there before it was an icon after all, such as one that changed its drawing. */
  pressed(): void {
    if (this.candidate) this.known = [...this.known.slice(-5), this.candidate];
    this.rest();
  }
  /** A cooldown runs, so nothing can be said about the drawing. */
  rest(): void { this.candidate = null; this.strangeFrom = null; this.last = null; this.still = 0; this.own = 0; }
}

export interface Sight {
  state: TrackerState;
  events: GcdEvent[];
  /** With each start: seconds the icon had been usable without a press. */
  late: number;
  /** False when something else is where the icon was. */
  visible: boolean;
  /** False while something lies over the icon, such as the glow of a key press. */
  clear: boolean;
  /** Since when the GCD could have been pressed, on the clock of the pictures. Null while it cannot. */
  idleFrom: number | null;
  /** When the running cooldown will be over. */
  endsAt: number | null;
  progress: number;
}

/** Everything that can be told from the pictures of one icon. */
export class IconWatcher {
  private tracker: GcdTracker;
  /** Looks for the middle anew while the remembered one has not proved right, in case the hotbar was moved a little. */
  private second: GcdTracker | null;
  private readonly icon = new IconLook();
  private idleFrom: number | null = null;
  private readyAt: number | null = null;
  /** The icon was dark or hidden since the cooldown ended, so waiting only counts from when it is lit again. */
  private blocked = false;
  private visible = true;
  private litFrames = 0;
  private unclearFrom: number | null = null;

  constructor(middle: { x: number; y: number } | null = null) {
    this.tracker = new GcdTracker(middle);
    this.second = middle ? new GcdTracker() : null;
  }
  get middle() { return this.tracker.middle; }
  get lastGcd() { return this.tracker.lastGcd; }

  push(gray: ArrayLike<number>, t: number): Sight {
    let r = this.tracker.push(gray, t, this.icon.calm);
    if (this.second) {
      this.second.push(gray, t);
      if (this.tracker.lastGcd !== null) this.second = null;
      else if (this.second.middle) { this.tracker = this.second; this.second = null; r = { state: this.tracker.state, progress: 1, events: [] }; }
    }
    let late = 0;
    for (const e of r.events) {
      if (e.type === 'ready') { this.readyAt = e.at; this.idleFrom = null; this.blocked = false; continue; }
      late = this.idleFrom === null ? 0 : Math.max(0, e.at - this.idleFrom);
      this.idleFrom = null;
      this.icon.pressed();
    }
    if (r.state === 'spinning') { this.visible = true; this.unclearFrom = null; this.idleFrom = null; this.icon.rest(); }
    // without the middle a running cooldown cannot be told from a still icon, so nothing is learned yet
    else if (this.tracker.middle && !this.tracker.turning) {
      const look = this.icon.look(gray, t, r.state === 'ready');
      if (look) this.visible = look !== 'covered';
      if (look) this.unclearFrom = null;
      else this.unclearFrom ??= t;
      if (look === 'dark' || look === 'covered') { this.blocked = true; this.idleFrom = null; }
      this.litFrames = look === 'lit' ? this.litFrames + 1 : 0;
      if (this.litFrames > 1 && r.state === 'ready') this.idleFrom ??= this.blocked ? t : (this.readyAt ?? t);
    }
    return { state: r.state, events: r.events, late, visible: this.visible, clear: this.unclearFrom === null || t - this.unclearFrom < 0.1, idleFrom: this.idleFrom, endsAt: this.tracker.endsAt, progress: r.progress };
  }
}
