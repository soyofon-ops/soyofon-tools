import { describe, expect, it } from 'vitest';
import { mentionAt, search, toggled, without } from '../src/shared/mention';
import { cleanMessages, DEFAULT_SETTINGS, onlyFor, strayed, waiting, withHistory } from '../src/shared/secretary';

const bots = DEFAULT_SETTINGS.bots;
const [find, sort, check] = bots as [typeof bots[0], typeof bots[0], typeof bots[0]];
const end = (t: string) => mentionAt(t, t.length);

describe('an @ being typed', () => {
  it('is seen at the start, after Chinese and in full width', () => {
    expect(end('@')).toEqual({ from: 0, to: 1, query: '' });
    expect(end('請@小')).toEqual({ from: 1, to: 3, query: '小' });
    expect(end('請 ＠小研')).toEqual({ from: 2, to: 5, query: '小研' });
    expect(end('@小研@')).toMatchObject({ from: 3, query: '' });
  });
  it('is not one in an address, or one that is over', () => {
    for (const t of ['me@', 'a.b@example.com', '@小研 查', '沒有']) expect(end(t)).toBeNull();
    expect(mentionAt('查 @小 資料', 4)).toEqual({ from: 2, to: 4, query: '小' });
    expect(mentionAt('查 @小 資料', 1)).toBeNull();
  });
  it('goes out of the text and leaves the rest', () => {
    const t = '查 @小 資料';
    expect(without(t, mentionAt(t, 4)!)).toBe('查  資料');
  });
  it('finds by name first, then by what they do', () => {
    expect(search(bots, '')).toEqual(bots);
    expect(search(bots, '校')).toEqual([check]);
    expect(search(bots, '表')).toEqual([sort]);
    expect(search([{ ...find, skill: 'Bob 的事' }, { ...sort, name: 'BOB' }], 'bob').map((b) => b.id)).toEqual(['sort', 'find']);
    expect(search(bots, '沒有')).toEqual([]);
    expect(toggled(toggled(['a'], 'b'), 'a')).toEqual(['b']);
  });
});

describe('work for chosen helpers', () => {
  it('goes to nobody else', () => {
    expect(strayed([find, check], [find, check])).toBeNull();
    expect(strayed([find], [find, sort])).toContain('只指定了 小研');
    expect(strayed([find], [undefined])).not.toBeNull();
  });
  it('is asked for until everyone has some', () => {
    expect(waiting([find, check], new Set(['find']))).toContain('小校 還沒有拿到工作');
    expect(waiting([find, check], new Set(['find', 'check']))).toBe('');
    expect(onlyFor(['小研', '小校'])).toContain('小研、小校');
  });
  it('is kept with the message, and older talks still open', () => {
    const [a, b, c] = cleanMessages([{ id: '1', who: 'me', text: '查', to: ['小研', 5, ''] }, { id: '2', who: 'me', text: '舊的' }, { id: '3', who: 'me', text: '壞的', to: 'x' }]);
    expect(a!.to).toEqual(['小研']);
    expect(b).not.toHaveProperty('to');
    expect(c).not.toHaveProperty('to');
    expect(withHistory([a!], '再來')).toContain('使用者（指定交給 小研）：查');
  });
});
