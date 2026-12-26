import { SIZE } from '../src/shared/gcd';

/** One icon the way FF14 draws it: dark while casting, two white lines, and a white frame and circle on every key press. */
export function icon(o: { phase: number | null; cx: number; cy: number; cast?: boolean; pulse?: number | null; flash?: boolean; seed: number }): Uint8Array {
  let s = o.seed * 7919 + 1;
  const noise = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5;
  const g = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = x - o.cx;
    const dy = y - o.cy;
    const r = Math.hypot(dx, dy);
    let v = 90 + 60 * Math.sin(x / 3.1) * Math.cos(y / 4.3) + (x > 28 && y < 16 ? 50 : 0);
    if (o.cast) v *= 0.4;
    if (o.phase !== null) {
      const turn = (Math.atan2(dx, -dy) / (2 * Math.PI) + 1) % 1;
      v = turn < o.phase ? v * 0.8 + 50 : v * 0.6;
      // as recorded: the turning line shows a little late and never gets closer than this to the top again
      const hand = Math.min(0.96, Math.max(0, (o.phase - 0.04) / 0.96)) * 2 * Math.PI;
      const near = (a: number) => { const along = dx * Math.sin(a) - dy * Math.cos(a); return along > 0 && along < 22 ? Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) : 99; };
      if (Math.min(near(0), near(hand)) < 1) v = 245;
    }
    if (o.pulse != null) {
      if (r < 4 + 16 * o.pulse) v = v * 0.5 + 110;
      if (Math.max(Math.abs(dx), Math.abs(dy)) > 19) v = 235;
    }
    if (o.flash) v = 225 + 20 * noise();
    g[y * SIZE + x] = Math.max(0, Math.min(255, v + 16 * noise()));
  }
  return g;
}

