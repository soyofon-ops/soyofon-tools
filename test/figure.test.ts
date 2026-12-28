import { describe, expect, it } from 'vitest';
import { figureLayout, figureLayoutOf, pulledFigure, refit, toolsPlace } from '../src/shared/figure-layout';
import { keepWhole } from '../src/shared/geometry';
import { blend, boxOf, cleanFigureSettings, findMouth, finder, guessMoods, lids, mouthAt, planFigure, readFace, usualSettings } from '../src/shared/figure';

// the shape Live2DViewerEX writes: # in group names, entries without a movement, click areas with an address, physic3
const face = (n: string) => `expression${n}.exp3`;
const RAW = {
  FileReferences: {
    Moc: 'M_0.moc3', Textures: ['textures/T_0.png'], Physics: 'physics/P_0.physic3.json',
    Motions: {
      '其他#3': [{ Name: '回正', Sound: 'sounds/a#3.mp3', Expression: face('00'), NextMtn: '其他#2:回正' }, { Name: '墨镜（点击）', Expression: face('1') }],
      '其他#2': [{ Name: '回正', Expression: face('00'), NextMtn: '脸:回正' }, { Name: '猫耳（点击）', Expression: face('2') }],
      脸: [{ Name: '回正', File: 'motions/F_0.motion3.json', Expression: face('00') }, { Name: '点燃（点击）', File: 'motions/F#1.motion3.json', Expression: face('00'), NextMtn: '脸:回正' }, { Name: '难受（按键）', File: 'motions/F_0.motion3.json', Expression: face('3') }, { Name: '哭泣（按键）', File: 'motions/F_0.motion3.json', Expression: face('4') }, { Name: '嘻嘻（按键）', File: 'motions/F_0.motion3.json', Expression: face('5') }],
      Tick2: [{ Name: '笑一笑（待机）', File: 'motions/T_0.motion3.json' }, { Name: '不見了', File: 'motions/gone.motion3.json' }],
      Start: [{ Name: '初始化' }],
    },
    Expressions: ['00', '1', '2', '3', '4', '5'].map((n, i) => ({ Name: face(n), File: `expressions/E_${i}.exp3.json` })),
  },
  HitAreas: [{ Name: '蛋糕', Id: 'ArtMesh154', Motion: '脸:点燃（点击）' }, { Name: '刘海', Id: 'ArtMesh23', Motion: '其他#3:墨镜（点击）' }, { Name: '空的', Id: 'ArtMesh1' }],
  Groups: [{ Target: 'Parameter', Name: 'EyeBlink', Ids: ['ParamEyeLOpen'] }],
};
const FILES = ['m/M_0.moc3', 'm/textures/T_0.png', 'm/physics/P_0.physic3.json', 'm/motions/F_0.motion3.json', 'm/motions/F#1.motion3.json', 'm/motions/T_0.motion3.json', ...[0, 1, 2, 3, 4, 5].map((i) => `m/expressions/E_${i}.exp3.json`)];

describe('reading a model', () => {
  const p = planFigure(RAW, finder(FILES, 'm'));
  it('gives every file a plain name and leaves sounds behind', () => {
    expect(p.copies.every((c) => /^[a-z0-9.]+$/.test(c.to))).toBe(true);
    expect(new Set(p.copies.map((c) => c.to)).size).toBe(p.copies.length);
    expect(p.copies.some((c) => c.from.includes('sounds'))).toBe(false);
    expect(p.copies.find((c) => c.to === 'physics3.json')?.from).toBe('m/physics/P_0.physic3.json');
  });
  it('names faces after the entries that use them', () => {
    expect(p.figure.faces.map((f) => f.name)).toEqual(['回正', '墨镜', '猫耳', '难受', '哭泣', '嘻嘻']);
    expect(guessMoods(p.figure.faces)).toMatchObject({ 平常: 0, 開心: 5, 難過: 3, 生氣: null });
  });
  it('keeps entries without a movement, and finds what a click and an ending lead to', () => {
    const of = (id: number | null) => p.figure.actions.find((a) => a.id === id)!;
    const [cake, hair, nothing] = p.figure.spots;
    expect(of(cake!.action)).toMatchObject({ name: '点燃', motion: 1 });
    expect(of(of(cake!.action).next)).toMatchObject({ name: '回正', motion: 0, face: 0, next: null });
    expect(of(hair!.action)).toMatchObject({ name: '墨镜', motion: null, face: 1 });
    expect(nothing!.action).toBeNull();
    expect(p.figure.actions.filter((a) => a.name === '回正')).toHaveLength(1);
    expect(p.figure.idles).toBe(1);
    expect(p.figure.notes).toEqual(['有 1 個動作找不到檔案']);
  });
  it('says what is missing', () => {
    expect(() => planFigure(RAW, finder(FILES.slice(1), 'm'))).toThrow('.moc3');
    expect(() => planFigure(RAW, finder(FILES.filter((f) => !f.endsWith('.png')), 'm'))).toThrow('貼圖');
    expect(() => planFigure(null, () => null)).toThrow();
  });
  it('finds files whose case, slashes or folders differ, but never guesses between two', () => {
    const f = finder(['a/Tex/One.PNG', 'a/x/two.json', 'a/y/two.json', 'a/z#1.json'], 'a');
    expect(f('tex\\one.png')).toBe('a/Tex/One.PNG');
    expect(f('./lost/one.png')).toBe('a/Tex/One.PNG');
    expect(f('two.json')).toBeNull();
    expect(f('z%231.json')).toBe('a/z#1.json');
    expect(f('../../../etc/passwd')).toBeNull();
  });
});

describe('settings of a model', () => {
  const f = planFigure(RAW, finder(FILES, 'm')).figure;
  it('refuses what the model does not have', () => {
    const s = cleanFigureSettings({ show: 1, worn: 99, moods: { 開心: 1, 難過: 77 }, spots: { ArtMesh23: null, nope: 1, ArtMesh154: 55 }, held: { A: 1, B: 'x' }, blinkEvery: NaN }, f);
    expect(s).toMatchObject({ show: 25, worn: null, spots: { ArtMesh23: null }, held: { A: 1 }, blinkEvery: 4 });
    expect(s.moods).toMatchObject({ 開心: 1, 難過: 3 });
    expect(cleanFigureSettings(JSON.parse(JSON.stringify(s)), f)).toEqual(s);
    expect(cleanFigureSettings(undefined, f)).toEqual(usualSettings(f));
  });
});

describe('moving the face', () => {
  it('reads both kinds of face files and fades them in', () => {
    const [a] = readFace({ Parameters: [{ Id: 'P', Value: 2, Blend: 'Multiply' }, { Id: '', Value: 1 }, { Id: 'Q' }] });
    expect(blend(3, a!, 0)).toBe(3);
    expect(blend(3, a!, 1)).toBe(6);
    expect(readFace({ params: [{ id: 'P', val: 1 }, { id: 'Q', val: 5, calc: 'set' }] })).toEqual([{ id: 'P', value: 1, how: 'Add' }, { id: 'Q', value: 5, how: 'Overwrite' }]);
    expect(blend(1, { id: 'Q', value: 5, how: 'Overwrite' }, 0.5)).toBe(3);
    expect(readFace(null)).toEqual([]);
  });
  it('blinks shut and open again', () => {
    expect([-1, 0, 0.1, 0.31].map(lids)).toEqual([1, 1, 0, 1]);
    expect(lids(0.04)).toBeCloseTo(0.5);
  });
  it('closes the mouth at punctuation and finds the parameter for it', () => {
    expect([...'，。 !'].map((c) => mouthAt(c, 0))).toEqual([0, 0, 0, 0]);
    for (const c of '你好abc') { expect(mouthAt(c, 0)).toBeGreaterThan(0.3); expect(mouthAt(c, 0)).toBeLessThanOrEqual(0.9); }
    expect(findMouth(['ParamA1', 'PARAM_MOUTH_OPEN_Y'])).toBe('PARAM_MOUTH_OPEN_Y');
    expect(findMouth(['Param12'], { Param12: '嘴巴张开' })).toBe('Param12');
    expect(findMouth(['ParamAngleX'])).toBeNull();
  });
});

describe('a window cut to the model', () => {
  const o = { top: 100, step: 10, lines: [null, [40, 60], [45, 55], [0, 100], [10, 90], null] as ([number, number] | null)[] };
  it('goes around what is drawn, or the upper part of it', () => {
    const all = boxOf(o, 100)!;
    expect(all.x).toBeCloseTo(-2);
    expect(all.width).toBeCloseTo(104);
    expect(all.y).toBeCloseTo(108);
    expect(all.y + all.height).toBeCloseTo(150);
    const half = boxOf(o, 50)!;
    expect(half.width).toBeCloseTo(20.8);
    expect(half.y + half.height).toBeCloseTo(130);
    expect(boxOf({ ...o, lines: [null, null] }, 100)).toBeNull();
  });
  it('keeps the model\'s proportions at any size and is read back from the window', () => {
    for (const ratio of [0.5, 1, 1.4, 2.6]) for (const w of [90, 200, 480]) {
      const l = figureLayout(w, ratio);
      expect(Math.abs(l.frame.height / l.frame.width / ratio - 1)).toBeLessThan(0.02);
      expect(l.window.width).toBeGreaterThanOrEqual(Math.max(224, l.frame.width));
      expect(figureLayoutOf(l.window.height, ratio)).toEqual(l);
    }
    expect(pulledFigure(200, 100, 260, 2.6)).toBe(300);
  });
  it('keeps the feet in place and the scale of the same model', () => {
    const before = { id: 'a', width: 1000, height: 2000 };
    const place = { x: 500, y: 300, width: 300 };
    const was = figureLayout(300, 2);
    const half = refit(place, before, { id: 'a', width: 800, height: 1000 });
    const now = figureLayout(half.width, 1.25);
    expect(half.width).toBe(240);
    expect(half.y + now.window.height).toBe(300 + was.window.height);
    expect(half.x + now.window.width / 2).toBeCloseTo(500 + was.window.width / 2, 0);
    const other = refit(place, before, { id: 'b', width: 50, height: 50 });
    expect(figureLayout(other.width, 1).frame.height).toBe(was.frame.height);
  });
});

describe('a very small figure', () => {
  const width = (t: ReturnType<typeof toolsPlace>) => (t.rows === 1 ? 6 * t.size + 5 * t.gap : 3 * t.size + 2 * t.gap) + 8;
  it('keeps every button on the screen, wherever she stands', () => {
    for (const tall of [60, 90, 160, 480]) for (const ratio of [0.5, 1.4, 3]) {
      const { frame, window: w } = figureLayout(tall / ratio, ratio);
      expect(frame.height).toBe(tall);
      for (const [from, to] of [[0, w.width], [frame.x, w.width], [0, frame.x + frame.width]] as const) for (const side of ['left', 'right'] as const) {
        const t = toolsPlace(frame, from, to, side);
        expect(t.left).toBeGreaterThanOrEqual(from);
        expect(t.left + width(t)).toBeLessThanOrEqual(to);
        // above her, in the room that is there for them
        if (t.rows === 2) expect(2 * t.size + t.gap + 6).toBeLessThanOrEqual(frame.y);
      }
    }
  });
  it('stays on the screen as a whole, with room for the buttons', () => {
    const { frame } = figureLayout(60 / 2, 2);
    const area = { x: 0, y: 25, width: 1920, height: 1000 };
    for (const at of [{ x: -900, y: -900 }, { x: 5000, y: 5000 }, { x: 570, y: -54 }]) {
      const p = keepWhole(at, frame, area);
      expect(p.y).toBeGreaterThanOrEqual(area.y);
      expect(p.y + frame.y + frame.height).toBeLessThanOrEqual(area.y + area.height);
      expect(p.x + frame.x).toBeGreaterThanOrEqual(area.x);
      expect(p.x + frame.x + frame.width).toBeLessThanOrEqual(area.x + area.width);
    }
    expect(keepWhole({ x: 570, y: -54 }, frame, area)).toEqual({ x: 570, y: 25 });
  });
  it('leaves the buttons as they were where there is room', () => {
    const { frame, window: w } = figureLayout(480 / 1.4, 1.4);
    expect(toolsPlace(frame, 0, w.width, 'left')).toEqual({ left: frame.x, size: 36, gap: 4, rows: 1 });
  });
});
