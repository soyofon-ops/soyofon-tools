import type { GameClock } from './types';

/** FF14: one game day is 70 real minutes, counted from 1970. */
export const FF14: GameClock = { name: 'ET', rate: 1440 / 70, offset: 0 };

const wrap = (minutes: number) => ((minutes % 1440) + 1440) % 1440;

/** Minutes since game midnight, 0 to 1440. */
export function gameMinutes(at: number, g: GameClock): number {
  return wrap((at / 60000) * g.rate + g.offset);
}

/** The same clock set so that it shows `minutes` at the moment `at`. */
export function setGameTo(at: number, g: GameClock, minutes: number): GameClock {
  return { ...g, offset: wrap(minutes - (((at / 60000) * g.rate) % 1440)) };
}

/** Another speed without a jump in the time shown. */
export function setRate(at: number, g: GameClock, rate: number): GameClock {
  return setGameTo(at, { ...g, rate }, gameMinutes(at, g));
}

export function hhmm(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60))}:${two(Math.floor(minutes % 60))}`;
}
