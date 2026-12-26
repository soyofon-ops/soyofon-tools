import { describe, expect, it } from 'vitest';
import { clockWidthOf, layout, smallText, MIN_WIDTH, pulledWidth } from '../src/shared/clock-layout';
import { FF14, gameMinutes, hhmm, setGameTo, setRate } from '../src/shared/game-time';
import { clean, cleanClock, DEFAULTS } from '../src/shared/settings';
import type { Theme } from '../src/shared/types';

const themes: Theme[] = ['light', 'wing', 'sword'];

describe('clock layout', () => {
  it('drops the date first, then the seconds', () => {
    expect([500, 230, 229, 150].map((w) => layout('light', w).mode)).toEqual(['full', 'full', 'min', 'min']);
    // the date is there at every size, and never too small to read
    for (const w of [150, 229, 330, 600]) expect((smallText(22, 800, w) * w) / 800).toBeGreaterThanOrEqual(11.5);
    expect(smallText(22, 800, 600)).toBe(22);
  });
  it('gets the clock width back from any window it made', () => {
    for (const t of themes) for (let w = MIN_WIDTH; w <= 1600; w++) expect(clockWidthOf(t, layout(t, w).window.width)).toBe(w);
  });
  it('follows the corner and stops at the smallest size', () => {
    for (const t of themes) {
      const before = layout(t, 400).window;
      const after = layout(t, pulledWidth(t, 400, 200, 200 * (before.height / before.width))).window;
      expect(Math.abs(after.width - before.width - 200)).toBeLessThan(3);
      expect(pulledWidth(t, 400, -5000, -5000)).toBe(MIN_WIDTH);
    }
  });
});

describe('game time', () => {
  it('runs 24 FF14 hours in 70 real minutes', () => {
    expect(gameMinutes(0, FF14)).toBe(0);
    expect(gameMinutes(35 * 60000, FF14)).toBeCloseTo(720, 6);
    expect(gameMinutes(70 * 60000, FF14) % 1440).toBeCloseTo(0, 6);
  });
  it('can be set by hand and keeps its time when the speed changes', () => {
    const at = 1798205166000;
    const set = setGameTo(at, FF14, 8 * 60 + 5);
    expect(hhmm(gameMinutes(at + 1, set))).toBe('08:05');
    expect(gameMinutes(at, setRate(at, set, 12))).toBeCloseTo(485, 3);
  });
});

describe('settings file', () => {
  it('survives junk, old files and out-of-range values', () => {
    expect(clean(null)).toEqual(DEFAULTS);
    expect(clean({ float: { x: 1 }, pinned: 'yes', clock: [], place: { x: NaN, y: 0, width: 5 } })).toEqual(DEFAULTS);
    expect(clean({ place: { x: 5, y: 6, width: 99999 } }).place).toEqual({ x: 5, y: 6, width: 1600 });
    const c = cleanClock({ theme: 'rainbow', opacity: 5, game: { name: '艾歐澤亞時間', rate: -3 } });
    expect(c).toMatchObject({ theme: 'light', opacity: 30, game: { name: '艾歐澤亞', rate: 0, offset: 0 } });
  });
  it('changes only what a patch names', () => {
    const c = cleanClock({ ...DEFAULTS.clock, theme: 'wing' });
    expect(cleanClock({ ...c, locked: true }, c)).toEqual({ ...c, locked: true });
  });
});
