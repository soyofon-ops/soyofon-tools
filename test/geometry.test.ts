import { describe, expect, it } from 'vitest';
import { keepReachable, panelPlace, regionInFrame } from '../src/shared/geometry';

const main = { x: 0, y: 0, width: 2560, height: 1400 };

describe('window geometry', () => {
  it('brings a window back when its screen is gone', () => {
    const lost = { x: 3000, y: 100, width: 400, height: 200 };
    expect(keepReachable(lost, [main])).toEqual({ x: 1080, y: 600, width: 400, height: 200 });
    expect(keepReachable(lost, [main, { x: 2560, y: 0, width: 1920, height: 1080 }])).toEqual(lost);
  });
  it('opens the panel next to the tray icon on any taskbar edge', () => {
    const size = { width: 332, height: 300 };
    expect(panelPlace({ x: 2300, y: 1404, width: 24, height: 32 }, size, main)).toEqual({ x: 2146, y: 1088 });
    expect(panelPlace({ x: 2540, y: 1404, width: 24, height: 32 }, size, main).x).toBe(2560 - 332 - 12);
    expect(panelPlace({ x: 2000, y: 4, width: 24, height: 24 }, size, { x: 0, y: 32, width: 2560, height: 1408 }).y).toBe(44);
    expect(panelPlace({ x: 0, y: 0, width: 0, height: 0 }, size, main)).toEqual({ x: 2216, y: 1088 });
  });
  it('maps a region onto a scaled picture', () => {
    const r = { x: 100, y: 50, width: 40, height: 40, displayId: 1, displayWidth: 1280, displayHeight: 720 };
    expect(regionInFrame(r, { width: 1920, height: 1080 })).toEqual({ x: 150, y: 75, width: 60, height: 60 });
  });
});
