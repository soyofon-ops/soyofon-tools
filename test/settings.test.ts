import { describe, expect, it } from 'vitest';
import { clean, cleanFigureWindow, DEFAULTS } from '../src/shared/settings';
import { cleanFigureSettings } from '../src/shared/figure';

describe('standing still and letting the mouse through', () => {
  it('are two settings; what was locked before keeps doing both', () => {
    expect(clean({ clock: {}, secretary: { locked: true } }).secretary).toMatchObject({ locked: true, through: true });
    expect(clean({ clock: {}, secretary: { locked: true, through: false } }).secretary).toMatchObject({ locked: true, through: false });
    expect(clean({}).secretary).toEqual(DEFAULTS.secretary);
    const now = { ...DEFAULTS.secretary, locked: true, through: false };
    expect(cleanFigureWindow({ ...now, opacity: 50 }, now)).toEqual({ ...now, opacity: 50 });
    expect(cleanFigureWindow({ ...now, through: true }, now)).toMatchObject({ locked: true, through: true });
  });
});

describe('rest between movements', () => {
  const none = { faces: [], actions: [], spots: [] };
  it('is there for models from before, and stays in bounds', () => {
    expect(cleanFigureSettings({ idle: true }, none).rest).toBe(20);
    expect(cleanFigureSettings({ rest: 0 }, none).rest).toBe(0);
    expect(cleanFigureSettings({ rest: 999 }, none).rest).toBe(120);
  });
});

describe('talking to her', () => {
  it('has a shortcut of its own, and never one that cannot work', () => {
    expect(cleanFigureWindow({})).toMatchObject({ tap: true, key: 'Control+Alt+C' });
    expect(cleanFigureWindow({ tap: false, key: 'Control+Shift+Space' })).toMatchObject({ tap: false, key: 'Control+Shift+Space' });
    expect(cleanFigureWindow({ key: 'rm -rf' }).key).toBe('Control+Alt+C');
  });
});
