import { describe, expect, it } from 'vitest';
import { cleanPlans, cleanRuns, dueSince, lacks, nextTimes, newPlan, plannedTask, readTime, sayFully, sayWhen, splitSpoken, type When } from '../src/shared/schedule';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const base: When = { repeat: 'weekly', time: '08:30', date: '2026-12-28', days: [1, 2, 3, 4, 5], every: 3, from: '09:00', to: '22:00' };
const sat = at(26, 22, 30);

describe('the next times', () => {
  it('weekdays skip the weekend', () => expect(nextTimes(base, sat, 3)).toEqual([at(28, 8, 30), at(29, 8, 30), at(30, 8, 30)]));
  it('daily, and not the moment itself', () => expect(nextTimes({ ...base, repeat: 'daily' }, at(27, 8, 30), 2)).toEqual([at(28, 8, 30), at(29, 8, 30)]));
  it('one day a week', () => expect(nextTimes({ ...base, days: [0] }, sat, 2)).toEqual([at(27, 8, 30), new Date(2027, 0, 3, 8, 30).getTime()]));
  it('no day at all', () => expect(nextTimes({ ...base, days: [] }, sat, 3)).toEqual([]));
  it('once, before and after', () => { const w = { ...base, repeat: 'once' as const }; expect(nextTimes(w, sat, 3)).toEqual([at(28, 8, 30)]); expect(nextTimes(w, at(28, 9), 3)).toEqual([]); });
  it('every few hours starts anew each day', () => expect(nextTimes({ ...base, repeat: 'hours', every: 5 }, at(27, 13), 4)).toEqual([at(27, 14), at(27, 19), at(28, 9), at(28, 14)]));
  it('over midnight', () => expect(nextTimes({ ...base, repeat: 'hours', every: 2, from: '22:00', to: '02:00' }, at(27, 1), 4)).toEqual([at(27, 2), at(27, 22), at(28, 0), at(28, 2)]));
  it('all day long', () => expect(nextTimes({ ...base, repeat: 'hours', every: 12, from: '09:00', to: '09:00' }, at(27, 8), 3)).toEqual([at(27, 9), at(27, 21), at(28, 9)]));
  it('until', () => expect(nextTimes({ ...base, repeat: 'daily' }, sat, 99, at(29, 0))).toEqual([at(27, 8, 30), at(28, 8, 30)]));
});

describe('what has come due', () => {
  it('nothing before its time, once at its time', () => {
    expect(dueSince(base, sat, at(28, 8, 29))).toBeNull();
    expect(dueSince(base, sat, at(28, 8, 30))).toBe(at(28, 8, 30));
    expect(dueSince(base, at(28, 8, 30), at(28, 8, 31))).toBeNull();
  });
  it('several missed ones are one', () => expect(dueSince(base, sat, at(31, 12))).toBe(at(31, 8, 30)));
  it('a weekly one missed days ago', () => expect(dueSince({ ...base, days: [1] }, sat, new Date(2027, 0, 3, 12).getTime())).toBe(at(28, 8, 30)));
  it('once, long ago', () => expect(dueSince({ ...base, repeat: 'once' }, sat, new Date(2027, 1, 3).getTime())).toBe(at(28, 8, 30)));
  it('a later start does not bring back earlier times', () => expect(dueSince({ ...base, repeat: 'daily' }, at(27, 9), at(27, 9, 1))).toBeNull());
  it('over midnight', () => expect(dueSince({ ...base, repeat: 'hours', every: 2, from: '22:00', to: '02:00' }, sat, at(28, 0, 5))).toBe(at(28, 0)));
});

describe('words', () => {
  it('rhythms', () => {
    const say = (days: number[]) => sayWhen({ ...base, days });
    expect([say([1, 2, 3, 4, 5]), say([0, 6]), say([3, 5]), say([1]), say([0, 1, 2, 3, 4, 5, 6]), say([])]).toEqual(['週一到週五', '每週末', '每週三、五', '每週一', '每天', '還沒選星期']);
    expect(sayFully({ ...base, repeat: 'hours' })).toBe('每天 09:00 到 22:00，每 3 小時一次');
    expect(sayFully({ ...base, repeat: 'once' })).toBe('12/28 週一 08:30');
  });
  it('times as people type them', () => expect(['8:30', '0830', '8', '８：３０', '830', '24:00', '8:60', 'x', ''].map(readTime)).toEqual(['08:30', '08:30', '08:00', '08:30', '08:30', null, null, null, null]));
  it('her words come out of the report', () => {
    expect(splitSpoken('我先查一下。\n<說>有兩件要留意。</說>\n## 報告\n內容')).toEqual({ say: '有兩件要留意。', report: '## 報告\n內容' });
    expect(splitSpoken('只有報告')).toEqual({ say: '', report: '只有報告' });
    expect(splitSpoken('<說>該喝水了</說>')).toEqual({ say: '該喝水了', report: '該喝水了' });
  });
  it('the last report goes along', () => { expect(plannedTask('看公告', null)).toBe('看公告'); expect(plannedTask('看公告', { at: at(25, 8, 30), report: '舊的' })).toContain('12/25 週五 08:30'); });
});

describe('files', () => {
  it('a plan that is only half there', () => {
    const [p] = cleanPlans([{ id: 'a', bot: 'find', task: '看', on: true, when: { repeat: 'x', time: '25:00', days: [1, 1, 9, 'a'], every: 99, date: '2026-02-31' } }, { id: 'a' }, { id: '../x' }, 3], sat);
    expect(p).toMatchObject({ id: 'a', on: true, draft: false, since: sat, when: { repeat: 'weekly', time: '08:30', days: [1], every: 12 } });
    expect(cleanPlans('x')).toEqual([]);
  });
  it('unfinished and old runs', () => {
    const r = cleanRuns([{ id: '1', state: 'working', at: sat }, { id: '2', state: 'done', at: sat - 40 * 86400000 }, { id: '3', state: 'done', at: sat + 1 }], sat + 2);
    expect(r.map((x) => [x.id, x.state, x.why])).toEqual([['3', 'done', ''], ['1', 'stopped', '程式中途關掉了']]);
  });
  it('what is missing', () => {
    const p = { ...newPlan('a', 'find', sat), task: '看' };
    expect([lacks(p, sat), lacks({ ...p, task: ' ' }, sat), lacks({ ...p, when: { ...base, days: [] } }, sat), lacks({ ...p, when: { ...base, repeat: 'once' } }, at(29, 0))]).toEqual([null, '還沒寫要做什麼', '至少選一天', '這個時間已經過了']);
  });
});
