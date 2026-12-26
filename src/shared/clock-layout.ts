import type { Rect, Theme } from './types';

/** Room above the clock for the buttons that appear on hover. */
export const TOOLBAR = 54;
/** Room around the frame for the resize dot. */
export const EDGE = 9;
export const MIN_WIDTH = 150;
export const MAX_WIDTH = 1600;
/** Below this the seconds go. The date stays at every size. */
export const SECONDS_FROM = 230;

export type Mode = 'full' | 'min';

/** Share of the clock's width that light and wings reach past it. Left and right must not depend on the mode. */
const BLEED: Record<Theme, { left: number; right: number; top: number; bottom: number; aspect: number; minAspect: number }> = {
  light: { left: 0.06, right: 0.115, top: 0.05, bottom: 0.095, aspect: 300 / 800, minAspect: 210 / 520 },
  wing: { left: 0.07, right: 0.065, top: 0.05, bottom: 0.04, aspect: 350 / 880, minAspect: 350 / 880 },
  sword: { left: 0.09, right: 0.08, top: 0.05, bottom: 0.03, aspect: 330 / 900, minAspect: 330 / 900 },
};

export interface ClockLayout {
  mode: Mode;
  /** The clock itself, inside the window. */
  clock: Rect;
  /** The dashed frame shown on hover, inside the window. */
  frame: Rect;
  window: { width: number; height: number };
}

export const modeFor = (width: number): Mode => (width >= SECONDS_FROM ? 'full' : 'min');

export function clockHeight(theme: Theme, width: number, mode = modeFor(width)): number {
  const b = BLEED[theme];
  return width * (mode === 'min' ? b.minAspect : b.aspect);
}

export function layout(theme: Theme, clockWidth: number): ClockLayout {
  const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, clockWidth)));
  const b = BLEED[theme];
  const mode = modeFor(width);
  const height = clockHeight(theme, width, mode);
  const frame: Rect = { x: EDGE, y: TOOLBAR, width: Math.round(width * (1 + b.left + b.right)), height: Math.round(height + width * (b.top + b.bottom)) };
  return {
    mode, frame,
    clock: { x: EDGE + width * b.left, y: TOOLBAR + width * b.top, width, height },
    window: { width: frame.width + 2 * EDGE, height: TOOLBAR + frame.height + EDGE },
  };
}

/** Smallest size of the date on the screen, in pixels. */
const READABLE = 11.5;
/** Size of the date in the units of a drawing that is `units` wide: as designed, but never too small to read. */
export const smallText = (usual: number, units: number, width: number): number => Math.max(usual, (READABLE * units) / width);

/** The clock width a window of this width was made for. */
export function clockWidthOf(theme: Theme, windowWidth: number): number {
  const b = BLEED[theme];
  return Math.round((windowWidth - 2 * EDGE) / (1 + b.left + b.right));
}

/** Clock width after the corner was pulled by (dx, dy), following the diagonal. */
export function pulledWidth(theme: Theme, start: number, dx: number, dy: number): number {
  const w = layout(theme, start).window;
  const ratio = w.height / w.width;
  const along = (dx + dy * ratio) / (1 + ratio * ratio);
  const b = BLEED[theme];
  return layout(theme, start + along / (1 + b.left + b.right)).clock.width;
}
