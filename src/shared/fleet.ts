import { bubblePlace, BUBBLE_WIDTH } from './bubble-layout';
import { TOOLBAR } from './clock-layout';
import type { Rect } from './types';

/** A helper at work, seen as a small saucer over her. It stays a moment after the work ended, to leave. */
export interface Ufo { id: string; /** Which of the colours. */ hue: number; state: 'working' | 'done' | 'failed' | 'stopped' }
export const HUES = 4;
/** Seconds until one that is leaving is gone. */
export const LEAVE = 1.6;

/** A colour nobody in the air has. The same helper gets the same one whenever it is free. */
export function pickHue(want: number, taken: number[]): number {
  const all = Array.from({ length: HUES }, (_, i) => (Math.max(0, want) + i) % HUES);
  return all.find((h) => !taken.includes(h)) ?? all[0]!;
}

export interface FleetPlace {
  window: Rect;
  size: number;
  /** Away from the bubble: where they come from and leave to. */
  away: 1 | -1;
  /** The middle of her head's top, inside the window. */
  base: { x: number; y: number };
  /** From there to the middle of the round they fly, and how far it reaches. */
  round: { x: number; y: number; rx: number; ry: number };
}
interface Around { /** How much of her is shown, in percent. */ shown: number; bubble: boolean; /** Her buttons are out, above her or, where there is no room, laid over her. */ buttons: 'none' | 'above' | 'over' }

/** They circle over her head, clear of the bubble and the buttons; beside her where there is no room above. */
export function fleetPlace(frame: Rect, work: Rect, { shown, bubble, buttons }: Around): FleetPlace {
  const size = Math.min(64, Math.round(20 + frame.height * 0.065));
  const b = bubblePlace(frame, work, shown);
  const away = b.side === 'left' ? 1 : -1;
  const right = work.x + work.width;
  let [lo, hi] = [work.x + 4, right - 4];
  // the bubble's body begins 40 from the side of its window that is next to her
  if (bubble) { if (away === 1) lo = Math.max(lo, b.x + BUBBLE_WIDTH - 40 + 8); else hi = Math.min(hi, b.x + 40 - 8); }
  const half = size * 0.9;
  const middle = frame.x + frame.width / 2;
  const within = (v: number, from: number, to: number) => (from > to ? (from + to) / 2 : Math.min(to, Math.max(from, v)));

  // between the bubble and the screen's edge the round stands upright
  const room = (hi - lo) / 2 - half;
  const upright = room < size * 0.9;
  let rx = upright ? Math.max(size * 0.25, room) : Math.min(Math.max(size * 1.45, frame.width * 0.3), room);
  let ry = size * (upright ? 1.45 : 0.5);
  let x = within(middle, lo + half + rx, hi - half - rx);
  let y = frame.y - 6 - ry - size * 0.45 - (buttons === 'above' ? TOOLBAR : 0);
  if (y - ry - size * 0.55 < work.y) {
    const beside = { x: middle + away * (frame.width * 0.4 + size * 1.65), y: Math.max(work.y + size * 1.05 + 2, frame.y + frame.height * 0.2) };
    if (beside.x - size * 1.35 - half >= work.x && beside.x + size * 1.35 + half <= right) { rx = size * 1.35; ry = size * 0.5; x = beside.x; y = beside.y; }
    else y = work.y + ry + size * 0.55 + 2 + (buttons === 'over' ? TOOLBAR : 0);
  }

  const [before, after] = away === 1 ? [3, 6.5] : [6.5, 3];
  const x1 = Math.max(work.x, Math.floor(frame.x - before * size));
  const y1 = Math.max(work.y, Math.floor(frame.y - TOOLBAR - 6 * size));
  const x2 = Math.min(right, Math.ceil(frame.x + frame.width + after * size));
  const y2 = Math.min(work.y + work.height, Math.ceil(frame.y + Math.max(frame.height * 0.2 + 2.5 * size, TOOLBAR + 4.5 * size)));
  const window = { x: x1, y: y1, width: Math.max(40, x2 - x1), height: Math.max(40, y2 - y1) };
  return { window, size, away, base: { x: middle - x1, y: frame.y - y1 }, round: { x: x - middle, y: y - frame.y, rx, ry } };
}

export interface Pose { x: number; y: number; turn: number; scale: number; show: number; /** On the near side of the round. */ near: boolean }
interface Flight { /** Seconds since it came, and since its work ended. */ age: number; gone: number | null; phase: number; seed: number; state: Ufo['state'] }

/** Where one is at a moment, seen from the middle of the round. `calm` for those who do not want things to move. */
export function pose(t: number, f: Flight, o: { size: number; rx: number; ry: number; away: 1 | -1 }, calm = false): Pose {
  const { size, away } = o;
  const a = (calm ? 0.6 : t * 0.62) + f.phase;
  const depth = Math.sin(a);
  const p: Pose = { x: Math.cos(a) * o.rx + depth * size * 0.35, y: depth * o.ry, turn: 0, scale: 0.9 + depth * 0.1, show: 1, near: depth > 0 };
  if (calm) return f.gone === null ? p : { ...p, show: f.gone < 0.8 ? 1 : 0 };
  p.y += Math.sin(t * 2.3 + f.seed * 1.7) * size * 0.05;
  p.turn = depth * -7;
  const left = (1 - Math.min(1, f.age / 0.9)) ** 3;
  p.x += away * left * size * 2.2;
  p.y -= left * size * 1.5;
  p.scale *= 1 - left * 0.6;
  p.show = Math.min(1, f.age / 0.35);
  if (f.gone === null) return p;
  const off = Math.min(1, Math.max(0, (f.gone - (f.state === 'stopped' ? 0 : 0.75)) / 0.75)) ** 2;
  p.show *= 1 - off;
  if (f.state === 'failed') {
    p.turn += Math.sin(f.gone * 22) * 9 * (1 - off);
    p.x += away * off * size * 1.4;
    p.y += off * size * 0.5;
  } else {
    if (f.state === 'done') p.y -= Math.sin(Math.min(1, f.gone / 0.7) * Math.PI) * size * 0.28;
    p.x += away * off * size * 2.6;
    p.y -= off * size * 2;
    p.turn += away * off * 18;
    p.scale *= 1 - off * 0.55;
  }
  return p;
}
