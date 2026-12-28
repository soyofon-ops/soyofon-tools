import { describe, expect, it } from 'vitest';
import { keyName, shortcutOf } from '../src/shared/keys';
import { cleanFile } from '../src/shared/rotation/file';
import { clean, DEFAULTS } from '../src/shared/settings';
import { notesBetween, place, Transport, TRACK_MAX, TRACK_MIN, trackLayout, trackWidthOf, tuneOf } from '../src/shared/track';

const file = cleanFile(null);
const plan = tuneOf(file, 'plan');
const loop = tuneOf(file, 'practice');

describe('tune', () => {
  it('holds every press of the plan, or of its loop from zero', () => {
    const p = file.plans.find((x) => x.job === 'whitemage')!;
    expect(plan.notes.length).toBe(p.steps.reduce((n, s) => n + 1 + s.o.length, 0));
    expect(plan.length).toBeCloseTo(150.5, 1);
    expect(loop.starts.length).toBe(12);
    expect(loop.starts[0]).toBe(0);
    expect(loop.length).toBeCloseTo(30, 5);
  });
  it('repeats the loop without a gap or a double', () => {
    const all = notesBetween(loop, -1, 300);
    expect(all.length).toBe(loop.notes.length * 10 + 1);
    expect(new Set(all.map((n) => n.key)).size).toBe(all.length);
    // read in pieces it is the same row of notes
    const pieces = Array.from({ length: 301 }, (_, i) => notesBetween(loop, i - 1, i)).flat();
    expect(pieces.map((n) => n.key)).toEqual(all.map((n) => n.key));
    expect(place(loop, 61)).toMatchObject({ round: 2 });
    expect(place(loop, -3)).toEqual({ round: 0, at: -3 });
  });
});

describe('play head', () => {
  const start = (tune = plan) => { const t = new Transport(tune, 5); t.toggle(1000); return t; };
  it('counts down, runs, and stops where it is', () => {
    const t = new Transport(plan, 5);
    expect(t.time(99)).toBe(-5);
    t.toggle(1000);
    expect(t.time(6000)).toBe(0);
    expect(t.time(16000)).toBe(10);
    t.toggle(16000);
    expect(t.time(90000)).toBe(10);
    t.toggle(90000);
    expect(t.time(91000)).toBe(11);
    t.restart(91000);
    expect(t.time(91000)).toBe(-5);
    expect(t.running).toBe(true);
  });
  it('does not drift in ten minutes, however it is read', () => {
    const t = start(loop);
    let now = 1000;
    for (let i = 0; i < 100_000; i++) { now += 6.05; t.time(now); }
    expect(t.time(1000 + 600_000)).toBe(595);
  });
  it('takes a late press for the GCD going by, and a slightly early one for the next', () => {
    const late = start();
    const s = plan.starts[10]!;
    const pressed = 6000 + (s + 0.9) * 1000;
    late.align(pressed);
    expect(late.time(pressed)).toBeCloseTo(s, 6);
    const early = start();
    const next = plan.starts.find((x) => x > s)!;
    early.align(6000 + (next - 0.3) * 1000);
    expect(early.time(6000 + (next - 0.3) * 1000)).toBeCloseTo(next, 6);
    const before = start();
    before.align(3000);
    expect(before.time(3000)).toBe(0);
  });
  it('goes back one GCD, also over the edge of a round', () => {
    const t = start(loop);
    t.back(6000 + 31_000);
    expect(t.time(37_000)).toBeCloseTo(28.5, 6);
    const first = start(loop);
    first.back(6000 + 1000);
    expect(first.time(7000)).toBe(0);
  });
  it('wraps to the next round when pressed just before the end of the loop', () => {
    const t = start(loop);
    t.align(6000 + 29_700);
    expect(t.time(35_700)).toBeCloseTo(30, 6);
    expect(place(loop, t.time(35_700))).toMatchObject({ round: 1, at: 0 });
  });
  it('knows when a plan is over, and starts anew with another mode', () => {
    const t = start();
    expect(t.over(6000 + 100_000)).toBe(0);
    expect(t.over(6000 + 160_000)).toBeGreaterThan(8);
    t.load(loop, 200_000);
    expect([t.running, t.time(0)]).toEqual([false, -5]);
  });
});

describe('track size', () => {
  it('gets its width back from the window, and always sees at least four seconds ahead', () => {
    for (let w = TRACK_MIN; w <= TRACK_MAX; w += 7) for (const boss of [false, true]) {
      const l = trackLayout(w, boss);
      expect(trackWidthOf(l.window.width)).toBe(w);
      expect((w - l.hit) / l.pace).toBeGreaterThan(4);
    }
  });
});

describe('shortcuts', () => {
  const key = (code: string, mods = '') => shortcutOf({ code, ctrlKey: mods.includes('c'), altKey: mods.includes('a'), shiftKey: mods.includes('s') });
  it('takes what works while playing and refuses what would block typing', () => {
    expect(key('KeyS', 'ca')).toEqual({ keys: 'Control+Alt+S' });
    expect(key('F9')).toEqual({ keys: 'F9' });
    expect(key('Numpad3')).toEqual({ keys: 'num3' });
    expect(key('KeyS')).toHaveProperty('problem');
    expect(key('KeyS', 's')).toHaveProperty('problem');
    expect(key('ControlLeft', 'c')).toBeNull();
    expect([keyName('Control+Alt+S', false), keyName('Alt+num3', false)]).toEqual(['Ctrl+Alt+S', 'Alt+數字鍵 3']);
    expect(keyName('Command+Alt+S', true)).toBe('Command+Option+S');
    expect(shortcutOf({ code: 'KeyS', ctrlKey: false, altKey: false, shiftKey: false, metaKey: true }, true)).toEqual({ keys: 'Command+S' });
  });
  it('never opens the track by itself and drops broken shortcuts', () => {
    const t = clean({ track: { visible: true, speed: 9, lead: 2.4, mode: 'x', keys: { toggle: 'F9', align: 'rm -rf' } } }).track;
    expect(t).toMatchObject({ visible: false, speed: 2, lead: 2, mode: 'plan', keys: { toggle: 'F9', align: 'Control+Alt+A' } });
    expect(clean({ track: { keys: { toggle: 'F9', align: 'F9' } } }).track.keys).toEqual(DEFAULTS.track.keys);
  });
});

describe('印 of a ninja', () => {
  it('scroll by one at a time, but only the first can hold the plan', () => {
    const f = cleanFile({ version: 2, job: 'ninja', current: { ninja: 'a' }, plans: [{ id: 'a', job: 'ninja', name: 'x', gcd: 2.12, loop: [0, 0], hits: [], steps: ['spinning', 'mten', 'mchi', 'raiton', 'raijuM'].map((g) => ({ g, o: [] })) }] });
    const tune = tuneOf(f, 'plan');
    expect(tune.notes.map((n) => n.id)).toEqual(['spinning', 'mten', 'mchi', 'raiton', 'raijuM']);
    expect(tune.starts.map((x) => Number(x.toFixed(2)))).toEqual([0, 2.12, 4.62]);
  });
});
