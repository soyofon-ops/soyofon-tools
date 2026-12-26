import { describe, expect, it } from 'vitest';
import { Judge, type Beat } from '../src/shared/monitor';
import { cleanFile } from '../src/shared/rotation/file';
import { Transport, tuneOf } from '../src/shared/track';

const spin: Beat = { state: 'spinning', visible: true, clear: true, idle: null, endsIn: 2, lastGcd: 2.44 };
const ready = (idle: number | null): Beat => ({ ...spin, state: 'ready', idle, endsIn: null });
const press = (late: number, ago = 0): Beat => ({ ...spin, pressed: { ago, late } });

describe('late or not', () => {
  it('warns after the tolerance, and counts the press', () => {
    const j = new Judge(0.15);
    j.hear(ready(0.02), 1000);
    expect(j.view(1100).phase).toBe('wait');
    expect(j.view(1140).phase).toBe('late');
    expect(j.view(1480).late).toBeCloseTo(0.5, 6);
    expect(j.hear(press(0.6, 0.02), 1600)).toBe(1580);
    expect(j.view(1600)).toMatchObject({ phase: 'spinning', tag: { late: 0.6 }, stats: { count: 1, slow: 1, lost: 0.6 } });
    j.hear(ready(0), 4000);
    j.hear(press(0.1), 4100);
    expect(j.view(4100)).toMatchObject({ tag: null, stats: { count: 2, slow: 1 } });
  });
  it('takes a long pause for a stop and does not count it', () => {
    const j = new Judge(0.15);
    j.hear(ready(0), 0);
    expect(j.view(5100).phase).toBe('rest');
    j.hear(press(9), 9000);
    expect(j.view(9000).stats).toEqual({ count: 1, slow: 0, lost: 0 });
  });
  it('says nothing while the skill cannot be used, is hidden, or glows', () => {
    const j = new Judge(0.15);
    j.hear(ready(null), 0);
    expect(j.view(3000).phase).toBe('busy');
    j.hear({ ...ready(1), clear: false }, 3000);
    expect(j.view(3100).phase).toBe('wait');
    j.hear({ ...ready(null), visible: false }, 3200);
    expect(j.view(3300).phase).toBe('covered');
  });
  it('leaves out the time the boss is out of reach', () => {
    const j = new Judge(0.15);
    j.setAway(true, 0);
    j.hear(ready(0), 1000);
    expect(j.view(3000).phase).toBe('rest');
    j.setAway(false, 4000);
    expect(j.view(4100).phase).toBe('wait');
    expect(j.view(4400).phase).toBe('late');
    j.hear(press(3.5), 4500);
    expect(j.view(4500).stats.lost).toBeCloseTo(0.5, 6);
  });
});

describe('a track that waits for the press', () => {
  const file = cleanFile(null);
  const plan = tuneOf(file, 'plan');
  const loop = tuneOf(file, 'practice');
  const make = (tune = plan, lead = 5) => { const t = new Transport(tune, lead); t.setFollow(true, 0); return t; };
  it('stops at every GCD until it comes', () => {
    const t = make();
    t.toggle(1000);
    expect(t.time(5000)).toBe(-1);
    expect(t.time(9000)).toBe(0);
    t.pressed(9000, 9000);
    expect(t.time(10000)).toBeCloseTo(1, 6);
    expect(t.time(30000)).toBeCloseTo(plan.starts[1]!, 6);
    t.pressed(30000, 30050);
    expect(t.time(30050)).toBeCloseTo(plan.starts[1]! + 0.05, 6);
  });
  it('goes one GCD further with every press, also when they come early', () => {
    const t = make(loop);
    let now = 0;
    t.pressed(now, now);
    for (let i = 1; i <= 40; i++) {
      now += 2430 + (i % 3) * 400;
      t.pressed(now, now);
      const n = loop.starts.length;
      expect(t.time(now)).toBeCloseTo(Math.floor(i / n) * loop.length + loop.starts[i % n]!, 5);
    }
  });
  it('starts with the first press, but not out of a pause', () => {
    const t = make();
    t.pressed(500, 500);
    expect([t.running, t.time(500)]).toEqual([true, 0]);
    t.toggle(1500);
    t.pressed(3000, 3000);
    expect([t.running, t.time(3000)]).toEqual([false, 1]);
  });
  it('goes on by the clock when the icon can no longer be seen', () => {
    const t = make();
    t.pressed(0, 0);
    expect(t.time(60000)).toBeCloseTo(plan.starts[1]!, 6);
    t.setFollow(false, 60000);
    expect(t.time(61000)).toBeCloseTo(plan.starts[1]! + 1, 6);
    expect(t.gate).toBeNull();
  });
  it('waits on through a pause, and can be let go by hand', () => {
    const t = make();
    t.pressed(0, 0);
    t.toggle(9000);
    t.toggle(20000);
    expect(t.time(30000)).toBeCloseTo(plan.starts[1]!, 6);
    t.align(30000);
    expect(t.time(31000)).toBeCloseTo(plan.starts[1]! + 1, 6);
  });
  it('comes to the end of the plan', () => {
    const t = make();
    let now = 0;
    for (let i = 0; i < plan.starts.length; i++) { t.pressed(now, now); now += 2500; }
    expect(t.gate).toBeNull();
    expect(t.over(now + 5000)).toBeGreaterThan(3);
  });
});
