import type { Rect } from './types';

/** The see-through window the bubble is drawn in. It keeps this size, so nothing jumps while she speaks. */
export const BUBBLE_WIDTH = 384;
export const BUBBLE_HEIGHT = 680;
/** Where the tail ends, from the side of the window that is next to her. */
export const TIP = 6;

export type Side = 'left' | 'right';
export interface BubblePlace { x: number; y: number; height: number; side: Side; /** Height of the tail's end inside the window. */ tip: number }

/** Beside her head, on the side with the screen's middle; the other one only when there is no room. */
export function bubblePlace(frame: Rect, work: Rect, shown: number): BubblePlace {
  const height = Math.min(BUBBLE_HEIGHT, work.height);
  const inset = Math.min(60, frame.width * 0.18);
  // the face sits lower in the picture the less of her is shown
  const face = frame.y + frame.height * Math.min(0.5, 0.17 * (100 / shown));
  const left = Math.round(frame.x + inset + TIP - BUBBLE_WIDTH);
  const right = Math.round(frame.x + frame.width - inset - TIP);
  const fits = { left: left >= work.x, right: right + BUBBLE_WIDTH <= work.x + work.width };
  const inward: Side = frame.x + frame.width / 2 > work.x + work.width / 2 ? 'left' : 'right';
  const other: Side = inward === 'left' ? 'right' : 'left';
  const side = fits[inward] || !fits[other] ? inward : other;
  const y = Math.round(Math.min(Math.max(face - height * 0.42, work.y), work.y + work.height - height));
  return { x: side === 'left' ? left : right, y, height, side, tip: Math.round(Math.min(height - 40, Math.max(40, face - y))) };
}

/** Top of the bubble and of what hangs below it, so that both stay in the window. */
export function stack(tip: number, bubble: number, below: number, height: number): { top: number; at: number } {
  const gap = below ? 12 : 0;
  const top = Math.max(8, Math.min(tip - bubble + 24, height - bubble - gap - below - 8));
  return { top, at: tip - top };
}

/** The outline of a bubble with its tail on the right. `at` is where the tail points, seen from the bubble's top. */
export function outline(style: 'glass' | 'game', w: number, h: number, at: number): string {
  const n = (v: number) => Number(v.toFixed(1));
  const reach = w + 32;
  if (style === 'game') {
    const c = Math.min(14, h / 4);
    const t = Math.min(h - 8, Math.max(c + 14, at - 8));
    const end = Math.min(h + 10, Math.max(4, at));
    return `M0 0H${n(w - c)}L${n(w)} ${n(c)}V${n(t - 12)}L${n(reach)} ${n(end)}L${n(w)} ${n(t + 6)}V${n(h)}H${n(c)}L0 ${n(h - c)}Z`;
  }
  const r = Math.min(20, h / 2 - 11);
  const t = Math.min(h - r - 10, Math.max(r + 10, at - 6));
  const end = Math.min(h + 12, Math.max(-6, at));
  return `M${n(r)} 0H${n(w - r)}A${n(r)} ${n(r)} 0 0 1 ${n(w)} ${n(r)}V${n(t - 10)}C${n(w + 3)} ${n(t)} ${n(w + 14)} ${n((t + end) / 2 + 2)} ${n(reach)} ${n(end)}C${n(w + 18)} ${n(end + 3)} ${n(w + 6)} ${n(t + 12)} ${n(w)} ${n(t + 10)}V${n(h - r)}A${n(r)} ${n(r)} 0 0 1 ${n(w - r)} ${n(h)}H${n(r)}A${n(r)} ${n(r)} 0 0 1 0 ${n(h - r)}V${n(r)}A${n(r)} ${n(r)} 0 0 1 ${n(r)} 0Z`;
}
