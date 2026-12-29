import { describe, expect, it } from 'vitest';
import { bubblePlace, BUBBLE_WIDTH } from '../src/shared/bubble-layout';
import { fleetPlace, HUES, LEAVE, pickHue, pose, type FleetPlace } from '../src/shared/fleet';
import type { Rect } from '../src/shared/types';

const work = { x: 0, y: 30, width: 1920, height: 1010 };
const her = (x: number, y: number, height: number): Rect => ({ x, y, width: Math.round(height / 1.4), height });
/** Everything four of them touch during a whole round, on the screen. */
function reach(p: FleetPlace): { left: number; right: number; top: number; bottom: number } {
  const r = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (let t = 5; t < 16; t += 0.05) for (let i = 0; i < 4; i++) {
    const at = pose(t, { age: 5, gone: null, phase: (i * Math.PI) / 2, seed: i, state: 'working' }, { size: p.size, ...p.round, away: p.away });
    const x = p.window.x + p.base.x + p.round.x + at.x;
    const y = p.window.y + p.base.y + p.round.y + at.y;
    r.left = Math.min(r.left, x - p.size * 0.47); r.right = Math.max(r.right, x + p.size * 0.47);
    r.top = Math.min(r.top, y - p.size * 0.52); r.bottom = Math.max(r.bottom, y + p.size * 0.39);
  }
  return r;
}
const spots = [60, 100, 200, 480, 700].flatMap((h) => [0, 400, 1500, 1920 - Math.round(h / 1.4)].map((x) => her(x, 1040 - h, h)));

describe('the saucers over her', () => {
  it('stay clear of her head and her buttons, on the screen, at every size and place', () => {
    for (const f of spots) for (const bubble of [true, false]) for (const buttons of ['none', 'above'] as const) {
      const r = reach(fleetPlace(f, work, { shown: 100, bubble, buttons }));
      expect(r.bottom).toBeLessThanOrEqual(f.y - (buttons === 'above' ? 54 : 0));
      expect(r.left).toBeGreaterThanOrEqual(work.x);
      expect(r.right).toBeLessThanOrEqual(work.x + work.width);
      expect(r.top).toBeGreaterThanOrEqual(work.y);
    }
  });
  it('never cover the bubble', () => {
    for (const f of spots) {
      const b = bubblePlace(f, work, 100);
      const r = reach(fleetPlace(f, work, { shown: 100, bubble: true, buttons: 'none' }));
      if (b.side === 'left') expect(r.left).toBeGreaterThanOrEqual(b.x + BUBBLE_WIDTH - 40); else expect(r.right).toBeLessThanOrEqual(b.x + 40);
    }
  });
  it('fly beside her at the top of the screen, and over her in its corner', () => {
    const f = her(900, 34, 480);
    const p = fleetPlace(f, work, { shown: 100, bubble: true, buttons: 'none' });
    expect(p.round.x).toBeGreaterThan(f.width * 0.4);
    expect(reach(p).top).toBeGreaterThanOrEqual(work.y);
    for (const h of [60, 480]) { const r = reach(fleetPlace(her(1920 - Math.round(h / 1.4), 34, h), work, { shown: 100, bubble: true, buttons: 'none' })); expect(r.right).toBeLessThanOrEqual(1920); expect(r.top).toBeGreaterThanOrEqual(work.y); }
  });
  it('are drawn inside their window, which stays on her screen', () => {
    for (const f of [...spots, her(900, 34, 480), her(900, 34, 60), her(1877, 34, 60)]) for (const bubble of [true, false]) for (const buttons of ['none', 'above', 'over'] as const) {
      const p = fleetPlace(f, work, { shown: 100, bubble, buttons });
      const w = p.window;
      const r = reach(p);
      expect(r.left).toBeGreaterThanOrEqual(w.x); expect(r.top).toBeGreaterThanOrEqual(w.y);
      expect(r.right).toBeLessThanOrEqual(w.x + w.width); expect(r.bottom).toBeLessThanOrEqual(w.y + w.height);
      expect(w.x).toBeGreaterThanOrEqual(work.x); expect(w.y).toBeGreaterThanOrEqual(work.y);
      for (const v of Object.values(w)) expect(Number.isInteger(v)).toBe(true);
    }
  });
  it('are gone when their time is up, and stand still for those who want that', () => {
    const o = { size: 50, rx: 100, ry: 25, away: 1 as const };
    for (const state of ['done', 'failed', 'stopped'] as const) for (const calm of [true, false]) expect(pose(9, { age: 5, gone: LEAVE, phase: 0, seed: 0, state }, o, calm).show).toBe(0);
    const f = { age: 5, gone: null, phase: 1, seed: 0, state: 'working' as const };
    expect(pose(1, f, o, true)).toEqual(pose(7, f, o, true));
  });
  it('have different colours', () => {
    const taken: number[] = [];
    for (const want of [1, 1, 5, -1]) taken.push(pickHue(want, taken));
    expect(new Set(taken).size).toBe(HUES);
    expect(taken[0]).toBe(1);
  });
});
