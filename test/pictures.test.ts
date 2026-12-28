import { describe, expect, it } from 'vitest';
import { contentOf } from '../src/main/secretary/claude';
import { cleanPictures, cleanSent, fitted, HEAVY, kindOf, LONGEST, mediaOf } from '../src/shared/pictures';
import { cleanMessages, withHistory } from '../src/shared/secretary';

const png = (more = 10) => { const b = new Uint8Array(8 + more); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); return b; };
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

describe('pictures from a window', () => {
  it('are made as small as Claude looks at them, in the same shape', () => {
    expect(fitted(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitted(5152, 2576)).toEqual({ width: LONGEST, height: 1288 });
    expect(fitted(20, 90_000)).toEqual({ width: 1, height: LONGEST });
  });
  it('are known by their bytes, not by what they are called', () => {
    expect([kindOf(png()), kindOf(jpg), kindOf(new Uint8Array([0x3c, 0x73, 0x76, 0x67])), kindOf(new Uint8Array())]).toEqual(['png', 'jpg', null, null]);
  });
  it('are at most five, and nothing else gets through', () => {
    const p = { data: png(), width: 10, height: 10 };
    expect(cleanSent(Array(8).fill(p))).toHaveLength(5);
    expect(cleanSent([{ ...p, data: 'x' }, { ...p, width: 0 }, { ...p, height: LONGEST + 1 }, { ...p, data: png(HEAVY) }, null])).toEqual([]);
    expect(cleanSent('x')).toEqual([]);
  });
});

describe('pictures in the talk', () => {
  const file = `${'a1'.repeat(16)}.png`;
  it('are kept, and never lead out of their folder', () => {
    expect(cleanPictures([{ file, width: 3, height: 4 }, { file: '../../x.png', width: 3, height: 4 }, { file: 'C:\\x.png', width: 3, height: 4 }])).toEqual([{ file, width: 3, height: 4 }]);
    const m = cleanMessages([{ id: '1', who: 'me', parts: [], state: 'done', pictures: [{ file, width: 3, height: 4 }] }]);
    expect(m[0]!.pictures).toHaveLength(1);
    expect(cleanMessages(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
  it('leave a talk from before as it was', () => {
    expect(cleanMessages([{ id: '1', who: 'me', parts: [{ type: 'text', text: '舊的' }], state: 'done' }])[0]).not.toHaveProperty('pictures');
  });
  it('are spoken of when the talk was lost', () => {
    const m = cleanMessages([{ id: '1', who: 'me', parts: [], state: 'done', pictures: [{ file, width: 3, height: 4 }] }]);
    expect(withHistory(m, '再看一次')).toContain('附了 1 張圖');
  });
  it('go to Claude in front of the words', () => {
    expect(contentOf('你好')).toBe('你好');
    const a = { type: mediaOf('a.png'), data: 'QQ==' };
    expect(contentOf('這是什麼', [a])).toMatchObject([{ type: 'image', source: { media_type: 'image/png', data: 'QQ==' } }, { type: 'text', text: '這是什麼' }]);
    expect((contentOf('比一下', [a, a]) as { type: string }[]).map((b) => b.type)).toEqual(['text', 'image', 'text', 'image', 'text']);
  });
});
