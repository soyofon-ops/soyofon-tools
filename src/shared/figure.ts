/** What a Live2D model offers and how it is set up. Nothing here touches files or the screen. */

export const MOODS = ['平常', '開心', '難過', '生氣', '疑惑', '驚訝', '為難', '嫌棄'] as const;
export type Mood = (typeof MOODS)[number];

export interface Expression { id: number; name: string }
/** Something the model can be told to do: a movement, a face, or both. */
export interface Action { id: number; name: string; motion: number | null; face: number | null; /** What follows by itself. */ next: number | null }
/** A part of the picture that can be clicked. */
export interface Spot { id: string; name: string; action: number | null }

export interface Figure {
  id: string;
  name: string;
  faces: Expression[];
  actions: Action[];
  /** How many movements it plays by itself while nothing happens. */
  idles: number;
  spots: Spot[];
  hasPhysics: boolean;
  /** Things in the file that could not be used, in plain words. */
  notes: string[];
  /** What is seen of it, in its own units, once it has been drawn. The window takes its proportions from this. */
  shape?: { width: number; height: number };
  /** Parameter names the file gives, if any. */
  names: Record<string, string>;
}

export interface FigureSettings {
  /** How much of her is shown, from the head down: 25 to 100 percent of the height. */
  show: number;
  blink: boolean;
  /** Seconds between blinks. */
  blinkEvery: number;
  look: boolean;
  /** 0 to 150 percent. */
  lookBy: number;
  breath: boolean;
  physics: boolean;
  idle: boolean;
  /** Seconds she stands still between two of the movements she makes by herself. */
  rest: number;
  /** Null: the mouth is looked for. */
  mouth: string | null;
  /** 0 to 200 percent. */
  mouthBy: number;
  moods: Record<Mood, number | null>;
  /** Worn all the time, such as glasses. */
  worn: number | null;
  /** Changed answers to clicks. A spot that is not here does what the file says. */
  spots: Record<string, number | null>;
  /** Parameters held at a value. */
  held: Record<string, number>;
}

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown, d: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d);
const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

// ---- reading a model3.json, whoever wrote it

/** "难受（按键）" is called "难受". */
export const plainName = (s: string) => s.replace(/\s*[（(]\s*(点击|點擊|按键|按鍵|待机|待機|click|tap|key|idle)\s*[)）]\s*/gi, '').trim();
const faceKey = (s: string) => s.toLowerCase().replace(/\.json$/, '').replace(/\.exp3?$/, '');

const IDLE = /^(idle|tick\d*|wait|loop|待机|待機)/i;

export interface Plan {
  /** The rewritten settings, with plain file names of its own. */
  model3: Raw;
  figure: Omit<Figure, 'id' | 'name'>;
  /** Files to copy: from the source, to the new name. */
  copies: { from: string; to: string }[];
}

/**
 * Turns a model3.json into one with plain file names. Files made with Live2DViewerEX have group names with # in them,
 * entries without a movement, and click areas with their own fields; other viewers stumble over all three.
 * `find` answers with the real path of a file the settings mention, or null when it is not there.
 */
export function planFigure(raw: unknown, find: (path: string) => string | null): Plan {
  const files = obj(obj(raw)['FileReferences']);
  const copies: Plan['copies'] = [];
  const notes: string[] = [];
  const take = (path: string, to: string): string | null => {
    const from = path ? find(path) : null;
    if (!from) return null;
    copies.push({ from, to });
    return to;
  };

  const moc = take(text(files['Moc']), 'model.moc3');
  if (!moc) throw new Error('這個模型少了 .moc3 檔，請確認整個資料夾都有選到。');
  const textures = list(files['Textures']).map((t, i) => take(text(t), `texture${i}${/\.[a-z0-9]{3,4}$/i.exec(text(t))?.[0].toLowerCase() ?? '.png'}`));
  if (!textures.length || textures.some((t) => !t)) throw new Error('這個模型少了貼圖檔，請確認 textures 資料夾也有選到。');

  const faces: Expression[] = [];
  const expressions: Raw[] = [];
  const faceOf = new Map<string, number>();
  let lostFaces = 0;
  for (const e of list(files['Expressions']).map(obj)) {
    const id = faces.length;
    const file = take(text(e['File']), `face${id}.exp3.json`);
    if (!file) { lostFaces++; continue; }
    const name = text(e['Name']) || `表情 ${id + 1}`;
    faces.push({ id, name: faceKey(name) || name });
    expressions.push({ Name: `face${id}`, File: file });
    if (!faceOf.has(faceKey(name))) faceOf.set(faceKey(name), id);
  }
  if (lostFaces) notes.push(`有 ${lostFaces} 個表情找不到檔案`);

  const act: Raw[] = [];
  const idle: Raw[] = [];
  const actions: Action[] = [];
  const known = new Map<string, number>();
  const byAddress = new Map<string, number>();
  const follows = new Map<number, string>();
  const named = new Set<number>();
  let lost = 0;
  for (const [group, entries] of Object.entries(obj(files['Motions']))) {
    for (const [i, m] of list(entries).map(obj).entries()) {
      const path = text(m['File']);
      const face = faceOf.get(faceKey(text(m['Expression']))) ?? null;
      const given = text(m['Name']) || text(m['Text']);
      const base = plainName(given) || (list(entries).length > 1 ? `${group} ${i + 1}` : group) || `動作 ${actions.length + 1}`;
      const fades = { ...(typeof m['FadeInTime'] === 'number' ? { FadeInTime: m['FadeInTime'] } : {}), ...(typeof m['FadeOutTime'] === 'number' ? { FadeOutTime: m['FadeOutTime'] } : {}) };
      if (IDLE.test(group)) {
        const file = path && take(path, `idle${idle.length}.motion3.json`);
        if (file) idle.push({ File: file, ...fades }); else if (path) lost++;
        continue;
      }
      let motion: number | null = null;
      if (path) {
        const seen = known.get(path);
        if (seen !== undefined) motion = seen;
        else {
          const file = take(path, `act${act.length}.motion3.json`);
          if (file) { motion = act.length; known.set(path, motion); act.push({ File: file, ...fades }); } else lost++;
        }
      }
      if (motion === null && face === null) continue;
      // a face file is only numbered; the entry that uses it says what it is
      if (face !== null && given && !named.has(face)) { named.add(face); faces[face]!.name = base; }
      const id = actions.length;
      byAddress.set(`${group}:${given}`, id);
      if (!byAddress.has(`${group}:${plainName(given)}`)) byAddress.set(`${group}:${plainName(given)}`, id);
      if (!byAddress.has(group)) byAddress.set(group, id);
      const twin = actions.find((a) => a.name === base && a.face === face && (a.motion === motion || a.motion === null || motion === null));
      if (twin) { twin.motion ??= motion; byAddress.set(`${group}:${given}`, twin.id); byAddress.set(`${group}:${plainName(given)}`, twin.id); if (byAddress.get(group) === id) byAddress.set(group, twin.id); continue; }
      actions.push({ id, name: base, motion, face, next: null });
      follows.set(id, text(m['NextMtn']));
    }
  }
  const at = (address: string) => byAddress.get(address) ?? byAddress.get(address.split(':').map(plainName).join(':')) ?? null;
  for (const a of actions) { const next = at(follows.get(a.id) ?? ''); a.next = next === a.id ? null : next; }
  if (lost) notes.push(`有 ${lost} 個動作找不到檔案`);

  const spots: Spot[] = [];
  const areas: Raw[] = [];
  for (const h of list(obj(raw)['HitAreas']).map(obj)) {
    const id = text(h['Id']);
    if (!id || spots.some((s) => s.id === id)) continue;
    const motion = text(h['Motion']);
    spots.push({ id, name: text(h['Name']) || id, action: at(motion) });
    areas.push({ Id: id, Name: id });
  }

  const physics = take(text(files['Physics']), 'physics3.json') ?? take(text(obj(files['PhysicsV2'])['File']), 'physics3.json');
  const pose = take(text(files['Pose']), 'pose3.json');
  take(text(files['DisplayInfo']), 'cdi3.json');
  const groups = list(obj(raw)['Groups']).map(obj).filter((g) => list(g['Ids']).length).map((g) => ({ Target: 'Parameter', Name: text(g['Name']), Ids: list(g['Ids']).filter((x) => typeof x === 'string') }));

  return {
    copies,
    model3: {
      Version: 3,
      FileReferences: {
        Moc: moc, Textures: textures, ...(physics ? { Physics: physics } : {}), ...(pose ? { Pose: pose } : {}),
        Expressions: expressions, Motions: { ...(idle.length ? { Idle: idle } : {}), ...(act.length ? { Act: act } : {}) },
      },
      Groups: groups, HitAreas: areas,
    },
    figure: { faces, actions, idles: idle.length, spots, hasPhysics: !!physics, notes, names: {} },
  };
}

/** The names a cdi3.json gives to parameters. */
export function namesOf(raw: unknown): Record<string, string> {
  return Object.fromEntries(list(obj(raw)['Parameters']).map(obj).filter((p) => text(p['Id']) && text(p['Name'])).map((p) => [text(p['Id']), text(p['Name'])]));
}

/** Finds a mentioned file among the real ones: exactly, then without minding capitals, then by its name alone. */
export function finder(all: string[], base: string): (path: string) => string | null {
  const tidy = (p: string) => {
    const out: string[] = [];
    for (const part of p.replaceAll('\\', '/').split('/')) { if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); }
    return out.join('/').normalize('NFC');
  };
  const exact = new Map(all.map((p) => [tidy(p), p]));
  const loose = new Map(all.map((p) => [tidy(p).toLowerCase(), p]));
  const last = (p: string) => p.split('/').pop()!.toLowerCase();
  const byName = new Map<string, string | null>();
  for (const p of all) { const k = last(tidy(p)); byName.set(k, byName.has(k) ? null : p); }
  return (path) => {
    let plain = path;
    try { plain = decodeURIComponent(path); } catch { /* a real % in the name */ }
    for (const want of [path, plain]) {
      const p = tidy(`${base}/${want}`);
      const hit = exact.get(p) ?? loose.get(p.toLowerCase()) ?? byName.get(last(p));
      if (hit) return hit;
    }
    return null;
  };
}

// ---- settings

const HINTS: Record<Mood, RegExp[]> = {
  平常: [/回正|普通|正常|默认|預設|平常/, /default|normal|neutral|^expression0*$/i],
  開心: [/嘻|开心|開心|高兴|高興|笑/, /happy|smile|joy|fun|laugh/i],
  難過: [/难受|難受|难过|難過|伤心|傷心/, /哭|泪|淚/, /sad|cry|tear/i],
  生氣: [/生气|生氣|怒/, /angry|anger|mad/i],
  疑惑: [/疑/, /question|confus|doubt/i],
  驚訝: [/惊|驚|呆|愣/, /surpris|shock|amaz/i],
  為難: [/汗|为难|為難|尴尬|尷尬|困/, /sweat|troubl|awkward|embarr/i],
  嫌棄: [/鄙|嫌|无语|無語/, /disgust|contempt/i],
};

export function guessMoods(faces: Expression[]): Record<Mood, number | null> {
  return Object.fromEntries(MOODS.map((m) => {
    for (const r of HINTS[m]) { const f = faces.find((x) => r.test(x.name)); if (f) return [m, f.id]; }
    return [m, null];
  })) as Record<Mood, number | null>;
}

export const usualSettings = (f: Pick<Figure, 'faces'>): FigureSettings => ({
  show: 100, blink: true, blinkEvery: 4, look: true, lookBy: 100, breath: true, physics: true, idle: true, rest: 20,
  mouth: null, mouthBy: 100, moods: guessMoods(f.faces), worn: null, spots: {}, held: {},
});

export function cleanFigureSettings(v: unknown, f: Pick<Figure, 'faces' | 'actions' | 'spots'>, d = usualSettings(f)): FigureSettings {
  const s = obj(v);
  const face = (x: unknown, usual: number | null) => (x === null ? null : typeof x === 'number' && f.faces.some((e) => e.id === x) ? x : usual);
  const m = obj(s['moods']);
  const spots: Record<string, number | null> = {};
  for (const [id, a] of Object.entries(obj(s['spots']))) if (f.spots.some((p) => p.id === id) && (a === null || f.actions.some((x) => x.id === a))) spots[id] = a as number | null;
  const held: Record<string, number> = {};
  for (const [id, x] of Object.entries(obj(s['held'])).slice(0, 500)) if (typeof x === 'number' && Number.isFinite(x)) held[id] = x;
  return {
    show: num(s['show'], d.show, 25, 100),
    blink: flag(s['blink'], d.blink), blinkEvery: num(s['blinkEvery'], d.blinkEvery, 1, 12),
    look: flag(s['look'], d.look), lookBy: num(s['lookBy'], d.lookBy, 0, 150),
    breath: flag(s['breath'], d.breath), physics: flag(s['physics'], d.physics), idle: flag(s['idle'], d.idle), rest: num(s['rest'], d.rest, 0, 120),
    mouth: typeof s['mouth'] === 'string' && s['mouth'].length < 200 ? s['mouth'] : s['mouth'] === null ? null : d.mouth,
    mouthBy: num(s['mouthBy'], d.mouthBy, 0, 200),
    moods: Object.fromEntries(MOODS.map((k) => [k, face(m[k], d.moods[k])])) as Record<Mood, number | null>,
    worn: face(s['worn'], d.worn),
    spots: s['spots'] === undefined ? d.spots : spots, held: s['held'] === undefined ? d.held : held,
  };
}

// ---- how big she is

/** What is drawn, line by line from the top: how far left and right, or null for an empty line. */
export interface Outline { top: number; step: number; lines: ([number, number] | null)[] }

/** The box around the upper `show` percent of the figure, with a little air. */
export function boxOf(o: Outline, show: number): { x: number; y: number; width: number; height: number } | null {
  const first = o.lines.findIndex((l) => l);
  if (first < 0) return null;
  const last = o.lines.findLastIndex((l) => l);
  const count = Math.max(1, Math.round(((last - first + 1) * show) / 100));
  let [l, r] = [Infinity, -Infinity];
  for (const line of o.lines.slice(first, first + count)) if (line) { l = Math.min(l, line[0]); r = Math.max(r, line[1]); }
  const height = count * o.step;
  const air = 0.02 * Math.max(r - l, height);
  return { x: l - air, y: o.top + first * o.step - air, width: r - l + 2 * air, height: height + air };
}

// ---- parameters

const KNOWN: Record<string, string> = {
  ParamAngleX: '頭：左右轉', ParamAngleY: '頭：上下看', ParamAngleZ: '頭：歪頭', ParamEyeLOpen: '左眼開合', ParamEyeROpen: '右眼開合', ParamEyeLSmile: '左眼笑', ParamEyeRSmile: '右眼笑',
  ParamEyeBallX: '眼珠左右', ParamEyeBallY: '眼珠上下', ParamBrowLY: '左眉上下', ParamBrowRY: '右眉上下', ParamBrowLX: '左眉左右', ParamBrowRX: '右眉左右', ParamBrowLAngle: '左眉角度', ParamBrowRAngle: '右眉角度', ParamBrowLForm: '左眉形狀', ParamBrowRForm: '右眉形狀',
  ParamMouthForm: '嘴形', ParamMouthOpenY: '嘴巴開合', ParamCheek: '臉紅', ParamBodyAngleX: '身體：左右轉', ParamBodyAngleY: '身體：上下', ParamBodyAngleZ: '身體：歪斜', ParamBreath: '呼吸',
  ParamHairFront: '前髮搖動', ParamHairSide: '側髮搖動', ParamHairBack: '後髮搖動', ParamArmLA: '左手 A', ParamArmRA: '右手 A', ParamShoulderY: '肩膀',
};
const same = (id: string) => id.toLowerCase().replaceAll('_', '');
const KNOWN_LOOSE = new Map(Object.entries(KNOWN).map(([k, v]) => [same(k), v]));

export const paramName = (id: string, given: Record<string, string> = {}): string => KNOWN_LOOSE.get(same(id)) ?? given[id] ?? id;

/** The parameter that opens the mouth, when the file does not say. */
export function findMouth(ids: string[], names: Record<string, string> = {}): string | null {
  return ids.find((id) => same(id) === 'parammouthopeny') ?? ids.find((id) => /mouth.*open|lip.*sync|^parama$/i.test(id)) ?? ids.find((id) => /嘴.*(开|開|张|張)|口の開閉|口開閉/.test(names[id] ?? '')) ?? null;
}

/** How far the mouth is open while this character is being typed, 0 to 1. */
export function mouthAt(char: string, turn: number): number {
  if (!char || /[\s，。、！？；：,.!?;:…—「」『』（）()\n]/.test(char)) return 0;
  // no sound to follow, so the shape comes from the character itself: the same words always move the same way
  const n = ((char.codePointAt(0)! * 2654435761) >>> 0) / 4294967296;
  return 0.35 + 0.55 * n * (turn % 2 ? 0.7 : 1);
}

// ---- faces

export interface FacePart { id: string; value: number; how: 'Add' | 'Multiply' | 'Overwrite' }
/** Reads an exp3.json, or the older form some tools still write. */
export function readFace(raw: unknown): FacePart[] {
  const f = obj(raw);
  const how = (v: unknown): FacePart['how'] => (/^mult/i.test(text(v)) ? 'Multiply' : /^(over|set)/i.test(text(v)) ? 'Overwrite' : 'Add');
  return [...list(f['Parameters']).map(obj).map((p) => ({ id: text(p['Id']), value: p['Value'], how: how(p['Blend']) })), ...list(f['params']).map(obj).map((p) => ({ id: text(p['id']), value: p['val'], how: how(p['calc'] ?? 'add') }))]
    .filter((p): p is FacePart => !!p.id && typeof p.value === 'number' && Number.isFinite(p.value));
}
export function blend(now: number, part: FacePart, weight: number): number {
  if (part.how === 'Multiply') return now * (1 + (part.value - 1) * weight);
  return part.how === 'Overwrite' ? now + (part.value - now) * weight : now + part.value * weight;
}

/** How open the eyes are, `t` seconds after a blink began: shut quickly, opened a little slower. */
export const lids = (t: number): number => (t < 0 || t > 0.3 ? 1 : t < 0.08 ? 1 - t / 0.08 : t < 0.12 ? 0 : (t - 0.12) / 0.18);
