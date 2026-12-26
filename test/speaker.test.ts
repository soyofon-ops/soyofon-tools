import { describe, expect, it } from 'vitest';
import { bubblePlace, BUBBLE_WIDTH, outline, stack } from '../src/shared/bubble-layout';
import { pagesOf, REST, Speaker, spoken } from '../src/shared/speaker';

const run = (s: Speaker, seconds: number) => { let r = s.tick(0); const seen: string[] = []; let finished = 0; for (let t = 0; t < seconds; t += 0.05) { r = s.tick(0.05); if (r.finished) finished++; if (seen.at(-1) !== r.bubble.kind) seen.push(r.bubble.kind); } return { last: r, seen, finished }; };
const long = '今天的會議改到下午三點，地點沒有變。簡報我先整理成五頁，重點放在第二頁和第三頁。'.repeat(3);

describe('pages', () => {
  it('end at a sentence, lose nothing, and stay the same while more text comes', () => {
    const all = pagesOf(long);
    expect(all.length).toBeGreaterThan(1);
    expect(all.join('')).toBe(long);
    for (const p of all.slice(0, -1)) expect(p).toMatch(/。$/);
    for (let n = 1; n < long.length; n++) { const now = pagesOf(long.slice(0, n)); expect(all.slice(0, now.length - 1)).toEqual(now.slice(0, -1)); }
  });
  it('cope with text that has no place to break', () => {
    expect(pagesOf('字'.repeat(300)).join('')).toHaveLength(300);
    expect(pagesOf('')).toEqual([]);
    expect(pagesOf('a\nb\nc\nd\ne\nf').length).toBe(2);
  });
  it('are spoken words, not marks', () => {
    expect(spoken('## 標題\n- **重點** [連結](https://a.b/c)\nhttps://www.x.tw/y?z=1\n| a | b |\n|---|---|\n| 1 | 2 |')).toBe('標題\n重點 連結\nwww.x.tw\na　b\n1　2');
  });
});

describe('speaking', () => {
  it('thinks, types with a moving mouth, waits to be read, and goes away', () => {
    const s = new Speaker();
    s.begin();
    expect(s.tick(0.05).bubble.kind).toBe('think');
    s.say(['好，我來排。']);
    expect(s.tick(0.05)).toMatchObject({ bubble: { kind: 'say', text: '好', more: false } });
    s.end();
    const r = run(s, 12);
    expect(r.seen).toEqual(['say', 'none']);
    expect(r.finished).toBe(1);
    expect(r.last.mouth).toBe(0);
  });
  it('turns pages by itself, by a click, and not under the pointer', () => {
    const s = new Speaker();
    s.begin(); s.say([long]); s.end();
    expect(s.next()).toBe(true);
    const first = s.tick(0).bubble;
    expect(first).toMatchObject({ kind: 'say', text: pagesOf(long)[0], more: true });
    s.hold = true;
    run(s, 60);
    expect(s.tick(0).bubble).toEqual(first);
    s.hold = false;
    s.next();
    run(s, 0.5);
    expect((s.tick(0).bubble as { text: string }).text).toBe(pagesOf(long)[1]!.slice(0, 12));
    expect(run(s, 60).last.bubble.kind).toBe('none');
  });
  it('sends very long answers to the talk window', () => {
    const s = new Speaker();
    s.begin(); s.say([long.repeat(6)]); s.end();
    for (let i = 0; i < 11; i++) s.next();
    run(s, 1);
    expect(s.tick(0).bubble).toMatchObject({ kind: 'say', text: REST, cut: true, more: false });
    expect(s.next()).toBe(false);
  });
  it('finishes the sentence before it asks, and thinks on after the answer', () => {
    const s = new Speaker();
    s.begin(); s.say(['先問你一件事。']); s.question('週末要去哪裡？');
    expect(run(s, 1).seen).toEqual(['say', 'ask']);
    expect(run(s, 30).last.bubble.kind).toBe('ask');
    s.question(null);
    expect(run(s, 1).last.bubble.kind).toBe('think');
    s.say(['先問你一件事。', '收到。']);
    expect(run(s, 1).last.bubble).toMatchObject({ kind: 'say', text: '收到。' });
  });
  it('shows who is at work', () => {
    const s = new Speaker();
    s.begin(); s.say(['分頭去查。']); s.work([{ name: '小研', doing: '正在搜尋', state: 'working' }]);
    expect(run(s, 3).last.bubble.kind).toBe('works');
    s.work([{ name: '小研', doing: '', state: 'done' }]);
    expect(run(s, 1).last.bubble.kind).toBe('think');
    s.clear();
    expect(run(s, 1)).toMatchObject({ seen: ['none'], finished: 0 });
  });
});

describe('where the bubble goes', () => {
  const work = { x: 0, y: 0, width: 1920, height: 1040 };
  const her = (x: number, y: number) => ({ x, y, width: 220, height: 480 });
  it('is on the inner side, touching her, and never leaves the screen', () => {
    const r = bubblePlace(her(1650, 550), work, 100);
    expect(r.side).toBe('left');
    expect(r.x + BUBBLE_WIDTH).toBeGreaterThan(1650);
    const l = bubblePlace(her(30, 550), work, 100);
    expect(l.side).toBe('right');
    expect(l.x).toBeLessThan(250);
    for (const y of [0, 200, 560, 900]) { const p = bubblePlace(her(1650, y), work, 100); expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y + p.height).toBeLessThanOrEqual(1040); expect(p.tip).toBeGreaterThan(0); expect(p.tip).toBeLessThan(p.height); }
  });
  it('works on small and on second screens', () => {
    const p = bubblePlace({ x: -1000, y: 100, width: 200, height: 400 }, { x: -1280, y: 0, width: 1280, height: 600 }, 50);
    expect(p.height).toBe(600);
    expect(p.x).toBeGreaterThanOrEqual(-1280);
  });
  it('makes room for the choices below', () => {
    expect(stack(280, 100, 300, 680).top).toBe(204);
    expect(stack(280, 100, 560, 680).top).toBe(8);
    expect(stack(40, 200, 0, 680)).toEqual({ top: 8, at: 32 });
  });
  it('draws an outline at every size', () => {
    for (const st of ['glass', 'game'] as const) for (const h of [46, 60, 150, 260]) for (const at of [-10, 20, h, h + 40]) expect(outline(st, 200, h, at)).not.toMatch(/NaN|Infinity/);
  });
});

describe('typing to her', () => {
  it('keeps what she said last until the field is left', () => {
    const s = new Speaker();
    s.stay(true);
    s.begin();
    s.say(['好，我記下了。']);
    s.end();
    let last = s.tick(0);
    for (let t = 0; t < 60; t += 0.05) last = s.tick(0.05);
    expect(last.bubble).toMatchObject({ kind: 'say', text: '好，我記下了。' });
    s.stay(false);
    expect(s.tick(0.05).bubble.kind).toBe('say');
    for (let t = 0; t < 20; t += 0.05) last = s.tick(0.05);
    expect(last.bubble.kind).toBe('none');
  });
});
