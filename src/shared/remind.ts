import { dateOf, nearDay, readTime, timeOf } from './schedule';

/** Something she says at a set time. `due`: its time has come, and the user has not answered yet. */
export interface Reminder {
  id: string;
  /** What it is about, in a few words. */
  what: string;
  /** Her own words for that moment, written beforehand, so that nothing has to be asked for then. */
  say: string;
  at: number;
  state: 'set' | 'due' | 'told' | 'off';
  /** The computer slept or the program was closed when its time came. */
  late: boolean;
  /** When it was heard or called off. */
  end?: number;
}
export interface RemindWish { what: string; say: string; minutes?: number | undefined; time?: string | undefined; date?: string | undefined }

export const MAX_REMINDERS = 50;
export const LATER = 5 * 60_000;
/** More than this behind its time, she says that she is late. */
export const BEHIND = 60_000;
const DAY = 86_400_000;
/** The furthest ahead one can be set. */
export const FAR = 366 * DAY;

/** The moment that is meant, or why there is none. `asked` is when the user said it: "in ten minutes" counts from there. */
export function momentOf(w: Pick<RemindWish, 'minutes' | 'time' | 'date'>, asked: number, now = asked): number | string {
  let at: number;
  if (w.minutes !== undefined) {
    if (w.time !== undefined || w.date !== undefined) return 'minutes 和 time 只能給一種，沒有設。';
    if (!Number.isFinite(w.minutes) || w.minutes <= 0) return 'minutes 要大於 0，沒有設。';
    at = asked + w.minutes * 60_000;
    // the answer took longer than the time that was asked for
    if (at <= now) at = now;
  } else {
    const t = w.time === undefined ? null : readTime(w.time);
    if (!t) return '要給 minutes，或寫成 HH:MM 的 time，沒有設。';
    const [h, min] = t.split(':').map(Number) as [number, number];
    const n = new Date(now);
    if (w.date !== undefined) {
      const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(w.date);
      const day = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), h, min);
      if (!day || dateOf(day) !== w.date) return 'date 要寫成 YYYY-MM-DD 的實際日期，沒有設。';
      at = day.getTime();
      if (at <= now) return '這個時間已經過了，沒有設。';
    } else {
      at = new Date(n.getFullYear(), n.getMonth(), n.getDate(), h, min).getTime();
      if (at <= now) at = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, h, min).getTime();
    }
  }
  return at - now > FAR ? '最多只能設一年內的提醒，沒有設。' : at;
}

/** How long until then, in words. */
export function left(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  if (min <= 1) return '不到 1 分鐘';
  if (min < 60) return `還有 ${min} 分鐘`;
  const h = Math.floor(min / 60);
  return h >= 24 ? `還有 ${Math.floor(h / 24)} 天` : `還有 ${h} 小時${min % 60 ? ` ${min % 60} 分` : ''}`;
}
/** '12:00', or with the day when it is not today. */
export const whenOf = (at: number, now: number): string => { const day = nearDay(at, now); return day === '今天' ? timeOf(at) : `${day} ${timeOf(at)}`; };
/** What she says when it is time. */
export const spoken = (r: Reminder, now: number): string => (r.late ? `${whenOf(r.at, now)} 沒能叫到你，要提醒的是：${r.what}` : r.say || `時間到了：${r.what}`);

/** What the time has come for turns due. The same list comes back when there is nothing. */
export function ring(all: Reminder[], now: number): Reminder[] {
  return all.some((r) => r.state === 'set' && r.at <= now) ? all.map((r) => (r.state === 'set' && r.at <= now ? { ...r, state: 'due', late: now - r.at > BEHIND } : r)) : all;
}
/** Those that wait for an answer, the oldest first. */
export const dueOf = (all: Reminder[]): Reminder[] => all.filter((r) => r.state === 'due').sort((a, b) => a.at - b.at);
export const comingOf = (all: Reminder[]): Reminder[] => all.filter((r) => r.state === 'set').sort((a, b) => a.at - b.at);
/** What is over is kept for a day only. */
export const tidy = (all: Reminder[], now: number): Reminder[] => all.filter((r) => r.state === 'set' || r.state === 'due' || now - endOf(r) < DAY);
const endOf = (r: Reminder): number => r.end ?? r.at;
/** What is over, the latest first. */
export const overOf = (all: Reminder[], now: number): Reminder[] => tidy(all, now).filter((r) => r.state === 'told' || r.state === 'off').sort((a, b) => endOf(b) - endOf(a));
/** Changed by hand. Her words go when they are about something else now, or may name the old time. */
export function changed(r: Reminder, what: string, at: number): Reminder {
  const fits = what === r.what && (at === r.at || !/[\d點分半]/.test(r.say));
  return { ...r, what, at, say: fits ? r.say : '' };
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? [...v.trim()].slice(0, max).join('') : '');
export const cut = { what: (v: unknown) => text(v, 200), say: (v: unknown) => text(v, 200) };
export function cleanReminder(v: unknown, now = Date.now()): Reminder | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const state = (['set', 'due', 'told', 'off'] as const).find((s) => s === r['state']);
  if (typeof r['id'] !== 'string' || !r['id'] || typeof r['at'] !== 'number' || !Number.isFinite(r['at']) || !state || !cut.what(r['what'])) return null;
  return { id: r['id'], what: cut.what(r['what']), say: cut.say(r['say']), at: r['at'], state, late: r['late'] === true,
    // 0.26 and before did not write down when it ended
    ...(state === 'told' || state === 'off' ? { end: typeof r['end'] === 'number' && Number.isFinite(r['end']) ? r['end'] : Math.min(r['at'], now) } : {}) };
}
export const cleanReminders = (v: unknown): Reminder[] => (Array.isArray(v) ? v : []).flatMap((x) => cleanReminder(x) ?? []);
