import { EDGE, TOOLBAR } from './clock-layout';
import type { Rect } from './types';

/** How tall she may stand, in screen pixels. */
export const FIGURE_LOW = 160;
export const FIGURE_HIGH = 1600;
export const FIGURE_USUAL = 480;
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
