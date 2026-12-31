/** How much of the Claude plan is used, as Claude Code tells it. */
export interface Meter { id: string; name: string; /** 0 to 100. Null: Claude Code gave no number. */ used: number | null; /** When it starts over, in milliseconds. */ resets: number | null; /** The plan has no such limit. */ free?: true }
export interface Usage {
  busy: boolean;
  /** When these numbers came. Null: there are none yet. */
  at: number | null;
  plan: string | null;
  meters: Meter[];
  /** This way of signing in has no plan limits. */
  none: boolean;
  /** The last try brought nothing. Numbers from before are still here. */
  failed: boolean;
}
export const NO_USAGE: Usage = { busy: false, at: null, plan: null, meters: [], none: false, failed: false };

const FIVE = '目前這 5 小時';
type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});

function meter(id: string, name: string, v: unknown): Meter[] {
  const w = obj(v);
  const used = [w['utilization'], w['utilization_precise']].find((x): x is number => typeof x === 'number' && Number.isFinite(x));
  if (used === undefined) return [];
  return [{ id, name, used: Math.min(100, Math.max(0, Math.floor(used))), resets: resetOf(w) }];
}

function resetOf(w: Raw): number | null {
  const resets = typeof w['resets_at'] === 'string' ? Date.parse(w['resets_at']) : NaN;
  return Number.isNaN(resets) ? null : resets;
}

/** Makes sense of the answer, whose shape may change with any version of Claude Code. Null: nothing usable in it. */
export function readUsage(v: unknown, at: number): Usage | null {
  const a = obj(v);
  if (a['rate_limits_available'] === false) return { ...NO_USAGE, at, none: true };
  const r = obj(a['rate_limits']);
  const models = [
    ...meter('opus', '這一週的 Opus', r['seven_day_opus']),
    ...meter('sonnet', '這一週的 Sonnet', r['seven_day_sonnet']),
    ...(Array.isArray(r['model_scoped']) ? r['model_scoped'] : []).slice(0, 8).flatMap((m: unknown) => {
      const name = obj(m)['display_name'];
      return typeof name === 'string' && name.trim() ? meter(`model-${name}`, `這一週的 ${name.trim().slice(0, 30)}`, m) : [];
    }),
  ];
  const five = meter('five', FIVE, r['five_hour']);
  const others = [
    ...meter('week', '這一週', r['seven_day']),
    ...models.filter((m, i) => models.findIndex((x) => x.name === m.name) === i),
  ];
  if (!five.length && !others.length) return null;
  const said = a['subscription_type'];
  // Ultra, which Claude Code still calls max, has no limit for 5 hours once the account is verified: the week is told and the 5 hours are null.
  // Every other plan has one, so there it only means that no number came. No number is never taken for 0.
  const free = said === 'max' && r['five_hour'] == null && others.some((m) => m.id === 'week');
  const meters = [...(five.length ? five : [{ id: 'five', name: FIVE, used: null, resets: resetOf(obj(r['five_hour'])), ...(free ? { free: true as const } : {}) }]), ...others];
  const plan = free ? 'ultra' : said;
  return { ...NO_USAGE, at, meters, plan: typeof plan === 'string' && /^[a-z]{1,20}$/i.test(plan) ? plan[0]!.toUpperCase() + plan.slice(1) : null };
}

export const levelOf = (used: number | null): 'fine' | 'near' | 'full' => (used === null ? 'fine' : used >= 100 ? 'full' : used >= 80 ? 'near' : 'fine');

const DAYS = '日一二三四五六';
/** When a meter starts over, in words. Within a day it also says how long that is. */
export function sayReset(resets: number | null, now: number): string {
  if (resets === null) return '';
  const left = Math.ceil((resets - now) / 60_000);
  if (left <= 0) return '應該已經恢復，重新整理就會更新';
  const d = new Date(resets);
  const clock = `${d.getHours() < 12 ? '上午' : '下午'} ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (left >= 24 * 60) return `${d.getMonth() + 1} 月 ${d.getDate()} 日 週${DAYS[d.getDay()]} ${clock} 恢復`;
  const h = Math.floor(left / 60);
  const m = left % 60;
  return `${clock} 恢復，還有 ${[h ? `${h} 小時` : '', m ? `${m} 分` : ''].filter(Boolean).join(' ')}`;
}

export function sayAge(at: number, now: number): string {
  const min = Math.floor((now - at) / 60_000);
  return min < 1 ? '剛剛更新' : min < 60 ? `${min} 分鐘前更新` : `${Math.floor(min / 60)} 小時前更新`;
}
