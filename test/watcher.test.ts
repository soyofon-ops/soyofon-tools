import { describe, expect, it } from 'vitest';
import { SIZE } from '../src/shared/gcd';
import { IconWatcher, type Sight } from '../src/shared/watcher';
import { icon } from './icon';

const LENGTH = 2.44;
interface Turn { pause: number; /** Seconds of that pause the icon is dark. */ dark?: number }
type Over = (t: number, picture: Uint8Array) => Uint8Array;

/** Plays one cooldown after another, each followed by its pause. */
function watch(turns: Turn[], over: Over = (_, p) => p, middle?: { x: number; y: number }) {
  const w = new IconWatcher(middle);
  const starts = [1];
  turns.forEach((x) => starts.push(starts.at(-1)! + LENGTH + x.pause));
  const late: number[] = [];
  const seen: (Sight & { t: number })[] = [];
  for (let i = 0; i / 60 < starts.at(-1)! + 0.5; i++) {
    const t = i / 60;
    const k = starts.findLastIndex((s) => s <= t);
    const into = k < 0 ? 9 : t - starts[k]!;
    const spinning = into < LENGTH;
    const waited = into - LENGTH;
    const s = w.push(over(t, icon({ phase: spinning ? into / LENGTH : null, cx: 25, cy: 25, cast: spinning ? into > 0.8 && into < 1.4 : k >= 0 && waited < (turns[k]?.dark ?? 0), pulse: spinning && into < 0.8 ? (t * 5) % 1 : null, flash: k >= 0 && waited >= 0 && waited < 0.03, seed: i + 1 })), t);
    if (s.events.some((e) => e.type === 'start')) late.push(Number(s.late.toFixed(2)));
    seen.push({ ...s, t });
  }
  return { late, seen, w, starts };
}
/** Cooldowns of different lengths, one right after another. */
function turnsOf(lengths: number[], pauses: Record<number, number> = {}) {
  const w = new IconWatcher();
  const starts = [1];
  lengths.forEach((l, i) => starts.push(starts.at(-1)! + l + (pauses[i] ?? 0.04)));
  const late: number[] = [];
  const at: number[] = [];
  for (let i = 0; i / 60 < starts.at(-1)!; i++) {
    const t = i / 60;
    const k = starts.findLastIndex((x) => x <= t);
    const into = k < 0 ? 9 : t - starts[k]!;
    const s = w.push(icon({ phase: into < (lengths[k] ?? 0) ? into / lengths[k]! : null, cx: 24, cy: 24, pulse: into < 0.3 ? (t * 5) % 1 : null, seed: i + 1 }), t);
    for (const e of s.events) if (e.type === 'start') { at.push(e.at); late.push(s.late); }
  }
  return { starts, at, late };
}
const scene = (t: number) => Uint8Array.from({ length: SIZE * SIZE }, (_, p) => 90 + 60 * Math.sin(((p % SIZE) + t * 9) / 7) + 30 * Math.cos(Math.floor(p / SIZE) / 5));

describe('watching the icon', () => {
  it('counts the time the GCD lay ready', () => {
    const { late } = watch([{ pause: 0.04 }, { pause: 0.5 }, { pause: 0.04 }, { pause: 1.2 }]);
    expect(late.length).toBe(4);
    [0, 0.5, 0, 1.2].forEach((x, i) => expect(Math.abs(late[i]! - x)).toBeLessThan(0.06));
  });
  it('follows the short GCDs of a sage, and sees a wait after them', () => {
    const { starts, at, late } = turnsOf([2.44, 2.44, 1, 1.5, 2.44, 1, 1.5, 2.44], { 5: 0.8 });
    // the first is spent on finding the middle, the last begins as the pictures end
    expect(at.length).toBe(starts.length - 2);
    at.forEach((t, i) => expect(Math.abs(t - starts[i + 1]!)).toBeLessThan(0.05));
    late.forEach((x, i) => expect(Math.abs(x - (i === 5 ? 0.8 : 0))).toBeLessThan(0.1));
  });
  it('follows the long ones of a pictomancer', () => {
    const { starts, at, late } = turnsOf([2.5, 2.5, 4, 2.5, 3.3, 6, 2.5, 2.5], { 5: 0.8 });
    expect(at.length).toBe(starts.length - 2);
    late.forEach((x, i) => expect(Math.abs(x - (i === 5 ? 0.8 : 0))).toBeLessThan(0.1));
  });
  it('takes the 印 of a ninja and their 忍術 for one press, and none of it for a wait', () => {
    const { starts, at, late } = turnsOf([2.12, 2.12, 2.12, 0.5, 0.5, 1.5, 2.12, 2.12, 2.12]);
    const seen = at.map((t) => starts.findIndex((s) => Math.abs(s - t) < 0.1));
    expect(seen).toEqual([1, 2, 3, 6, 7, 8].slice(0, seen.length));
    late.forEach((x) => expect(x).toBeLessThan(0.1));
  });
  it('leaves out the time the icon was dark', () => {
    const { late } = watch([{ pause: 0.04 }, { pause: 0.9 }, { pause: 3, dark: 2.4 }, { pause: 2, dark: 2 }]);
    [0, 0.9, 0.6, 0].forEach((x, i) => expect(Math.abs(late[i]! - x)).toBeLessThan(0.08));
  });
  it('notices that something else is there, and goes on when the icon is back', () => {
    const turns = Array(9).fill({ pause: 0.5 });
    const { seen, late, starts } = watch(turns, (t, p) => (t > 11 && t < 17.8 ? scene(t) : p));
    const visible = (t: number) => seen.findLast((s) => s.t <= t)!.visible;
    expect([visible(10.9), visible(14), visible(17), visible(starts[7]! + 1)]).toEqual([true, false, false, true]);
    expect(seen.filter((s) => s.t > 12.5 && s.t < 17.8).every((s) => s.idleFrom === null)).toBe(true);
    // back in the middle of a turn: that one is not taken for a press, the next ones are right again
    expect(Math.max(...late)).toBeLessThan(0.6);
    expect(late.slice(-2).every((x) => Math.abs(x - 0.5) < 0.06)).toBe(true);
  });
  it('uses a remembered middle at once, and finds the right one if it is off', () => {
    const turns = [{ pause: 0.5 }, { pause: 0.5 }, { pause: 0.5 }];
    expect(watch(turns, undefined, { x: 25, y: 25 }).late.length).toBe(4);
    const off = watch(turns, undefined, { x: 16, y: 33 });
    expect(off.late.length).toBe(3);
    expect(Math.abs(off.w.middle!.x - 25)).toBeLessThan(1.6);
  });
});
