import { describe, expect, it } from 'vitest';
import { clean, cleanFigureWindow, cleanTools, DEFAULTS, toolOf } from '../src/shared/settings';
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

describe('the saucers of the helpers', () => {
  it('are shown for files from before, and stay off once turned off', () => {
    const { ufos: _, ...old } = { ...DEFAULTS.secretary, visible: true, opacity: 70 };
    expect(cleanFigureWindow(old)).toEqual({ ...old, ufos: true });
    expect(cleanFigureWindow({ ...old, ufos: false }).ufos).toBe(false);
  });
});

describe('the tools that are used', () => {
  it('are all of them for files from before, and nothing else in the file changes', () => {
    const { tools: _, ...old } = { ...DEFAULTS, clock: { ...DEFAULTS.clock, visible: false, theme: 'wing' as const }, place: { x: 10, y: 20, width: 500 } };
    expect(clean(old)).toEqual({ ...old, tools: { clock: true, secretary: true, ff14: true } });
  });
  it('stay as they were ticked, with the settings of the others kept', () => {
    const s = { ...DEFAULTS, tools: { clock: true, secretary: false, ff14: false }, secretary: { ...DEFAULTS.secretary, visible: true, opacity: 60 } };
    expect(clean(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(cleanTools({ clock: 'no', ff14: true }, s.tools)).toEqual({ clock: true, secretary: false, ff14: true });
  });
  it('own their commands; those of the program always work', () => {
    expect(['clock.reset', 'secretary.speak', 'track.set', 'rotation.open', 'monitor.set', 'region.pick', 'watch.set', 'record.set'].map(toolOf)).toEqual(['clock', 'secretary', 'ff14', 'ff14', 'ff14', 'ff14', 'ff14', 'ff14']);
    expect(['tool.set', 'settings.open', 'app.set', 'keys.pause', 'update.look', 'folder.open', 'quit'].map(toolOf)).toEqual(Array(7).fill(null));
  });
});
