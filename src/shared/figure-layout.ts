import { EDGE, TOOLBAR } from './clock-layout';
import type { Rect } from './types';

/** How tall she may stand, in screen pixels. */
export const FIGURE_LOW = 60;
export const FIGURE_HIGH = 1600;
export const FIGURE_USUAL = 480;
/** Shorter than this, buttons laid over her would leave nothing of her to take hold of, so they need their room above. */
export const FIGURE_SMALL = 130;
/** Before a model has been looked at: a standing figure. */
export const USUAL_RATIO = 1.4;
/** See-through room beside her, for arms and hair that swing out. */
const SIDE = 28;
/** The buttons and the words need this much, however slim she is. */
const LEAST = 260;

export interface FigureLayout { frame: Rect; window: { width: number; height: number } }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const cleanRatio = (r: number): number => (Number.isFinite(r) ? clamp(r, 0.25, 5) : USUAL_RATIO);

/** The frame hugs the figure: `ratio` is the model's height for its width. */
export function figureLayout(width: number, ratio: number): FigureLayout {
  const height = Math.round(clamp(width * ratio, FIGURE_LOW, FIGURE_HIGH));
  const w = Math.round(height / ratio);
  const all = Math.max(w + 2 * SIDE, LEAST);
  return { frame: { x: Math.round((all - w) / 2), y: TOOLBAR, width: w, height }, window: { width: all, height: TOOLBAR + height + EDGE } };
}

/** The layout a window of this height was made for. */
export const figureLayoutOf = (windowHeight: number, ratio: number): FigureLayout => figureLayout((windowHeight - TOOLBAR - EDGE) / ratio, ratio);

export function pulledFigure(start: number, dx: number, dy: number, ratio: number): number {
  return clamp(start + (dx + dy * ratio) / (1 + ratio * ratio), FIGURE_LOW / ratio, FIGURE_HIGH / ratio);
}

export interface Tools { left: number; /** Side of a button. */ size: number; gap: number; rows: 1 | 2 }

/**
 * Six buttons over a slim figure are wider than she is, and beside the screen's edge a part of them would be outside.
 * They stay in what is seen of the window (`from`..`to`, in its own pixels), smaller or in two rows where it is narrow.
 */
export function toolsPlace(frame: Rect, from: number, to: number, side: 'left' | 'right'): Tools {
  const room = to - from - 8;
  const one = Math.min(36, Math.floor((room - 8 - 5 * 4) / 6));
  const rows = one < 26 ? 2 : 1;
  const [size, gap] = rows === 1 ? [one, 4] : [22, 2];
  const wide = rows === 1 ? 6 * size + 5 * gap + 8 : 3 * size + 2 * gap + 8;
  const want = side === 'left' ? frame.x : frame.x + frame.width - wide;
  return { left: Math.round(clamp(want, from + 4, Math.max(from + 4, to - 4 - wide))), size, gap, rows };
}

/** What is seen of a model, in its own units. */
export interface Shape { id: string; width: number; height: number }

/**
 * The place for a new shape, with her feet where they were. The same model keeps its scale when more or less of it
 * is shown; another model takes over the height.
 */
export function refit(place: { x: number; y: number; width: number }, before: Shape | null, now: Shape): { x: number; y: number; width: number } {
  const was = figureLayout(place.width, before ? cleanRatio(before.height / before.width) : USUAL_RATIO);
  const ratio = cleanRatio(now.height / now.width);
  const width = clamp(before?.id === now.id ? (place.width * now.width) / before.width : was.frame.height / ratio, FIGURE_LOW / ratio, FIGURE_HIGH / ratio);
  const next = figureLayout(width, ratio);
  return { x: Math.round(place.x + (was.window.width - next.window.width) / 2), y: place.y + was.window.height - next.window.height, width };
}
