import type { Rect, Region } from './types';

/** Keep at least a grabbable part of the window on one of the screens. */
export function keepReachable(win: Rect, screens: Rect[], margin = 48): Rect {
  const reachable = screens.some((s) => {
    const w = Math.min(win.x + win.width, s.x + s.width) - Math.max(win.x, s.x);
    const h = Math.min(win.y + win.height, s.y + s.height) - Math.max(win.y, s.y);
    return w >= Math.min(margin, win.width) && h >= Math.min(margin, win.height);
  });
  const home = screens[0];
  if (reachable || !home) return win;
  return {
    ...win,
    x: Math.round(home.x + (home.width - win.width) / 2),
    y: Math.round(home.y + (home.height - win.height) / 2),
  };
}

/** True when the point lies inside the rectangle. */
export const inside = (p: { x: number; y: number }, r: Rect) => p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height;

/** Logical region to pixels of the captured picture, which may be scaled. */
export function regionInFrame(r: Region, frame: { width: number; height: number }): Rect {
  const sx = frame.width / r.displayWidth;
  const sy = frame.height / r.displayHeight;
  return { x: r.x * sx, y: r.y * sy, width: r.width * sx, height: r.height * sy };
}

/** Where the small panel opens: beside the tray icon, whichever edge the taskbar is on. */
export function panelPlace(tray: Rect, size: { width: number; height: number }, work: Rect, gap = 12): { x: number; y: number } {
  const known = tray.width > 0 && tray.height > 0;
  const cx = known ? tray.x + tray.width / 2 : work.x + work.width;
  const cy = known ? tray.y + tray.height / 2 : work.y + work.height;
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(hi, v)));
  return {
    x: clamp(cx - size.width / 2, work.x + gap, work.x + work.width - size.width - gap),
    y: cy > work.y + work.height / 2 ? Math.round(work.y + work.height - size.height - gap) : work.y + gap,
  };
}

/** A press that moves no further than this is a click, beyond it a drag. */
export const SHAKE = 6;

/** Keeps all of the frame inside the area, and the room above it. The window beside it may reach out. */
export function keepWhole(at: { x: number; y: number }, frame: Rect, area: Rect): { x: number; y: number } {
  const between = (v: number, lo: number, hi: number) => Math.round(Math.max(lo, Math.min(v, hi)));
  return { x: between(at.x, area.x - frame.x, area.x + area.width - frame.x - frame.width), y: between(at.y, area.y, area.y + area.height - frame.y - frame.height) };
}
