import { describe, expect, it } from 'vitest';
import { GcdTracker, type GcdEvent } from '../src/shared/gcd';
import { icon } from './icon';

/** Plays cooldowns with the given pauses between them and returns the true and the seen events. */
function play(pauses: number[], length: number, fps: number, cx: number, cy: number) {
  const starts = [1];
  pauses.forEach((p) => starts.push(starts.at(-1)! + length + p));
  const tracker = new GcdTracker();
  const seen: GcdEvent[] = [];
  for (let i = 0; i / fps < starts.at(-1)! + length + 0.5; i++) {
    const t = i / fps;
    const k = starts.findLastIndex((s) => s <= t);
    const into = k < 0 ? 9 : t - starts[k]!;
    const phase = into < length ? into / length : null;
    const pressing = into < 0.8 || (into > length - 0.5 && into < length);
    seen.push(...tracker.push(icon({ phase, cx, cy, cast: into > 0.8 && into < 1.4, pulse: pressing ? (t * 5) % 1 : null, flash: into >= length && into < length + 0.03, seed: i + 1 }), t).events);
  }
  return { starts, seen, tracker };
}

describe('reading the GCD sweep', () => {
  const pauses = [0.04, 0.04, 0.9, 0.04, 0.3, 1.8, 0.04];
  for (const [name, fps, cx, cy, off] of [['60 pictures a second', 60, 25, 25.5, 0.04], ['30 pictures a second', 30, 23, 24, 0.07], ['a badly framed icon', 60, 28, 21, 0.04]] as const) {
    it(`sees every cooldown with ${name}`, () => {
      const { starts, seen, tracker } = play(pauses, 2.44, fps, cx, cy);
      expect(Math.abs(tracker.middle!.x - cx)).toBeLessThan(1.6);
      const from = seen.filter((e) => e.type === 'start').map((e) => e.at);
      const to = seen.filter((e) => e.type === 'ready').map((e) => e.at);
      // the first cooldown is spent on finding the middle of the icon
      expect(from.length).toBe(starts.length - 1);
      expect(to.length).toBe(starts.length - 1);
      from.forEach((t, i) => expect(Math.abs(t - starts[i + 1]!)).toBeLessThan(off));
      to.forEach((t, i) => expect(Math.abs(t - starts[i + 1]! - 2.44)).toBeLessThan(off));
    });
  }
  it('follows a shorter cooldown at once', () => {
    const { seen } = play([0.04, 0.04], 2.0, 60, 24, 24);
    expect(seen.filter((e) => e.type === 'ready').length).toBe(2);
  });
  it('stays quiet when nothing turns', () => {
    const tracker = new GcdTracker();
    for (let i = 0; i < 600; i++) expect(tracker.push(icon({ phase: null, cx: 24, cy: 24, cast: i % 200 > 100, pulse: i % 120 < 30 ? (i % 30) / 30 : null, seed: i + 1 }), i / 60).events).toEqual([]);
    expect(tracker.state).toBe('searching');
  });
});
