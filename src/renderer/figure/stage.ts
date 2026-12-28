import 'pixi.js/unsafe-eval';
import { Application, extensions, loadTextures, RendererType } from 'pixi.js';
import { blend, boxOf, findMouth, lids, readFace, type FacePart, type Figure, type FigureSettings, type Mood, type Outline } from '../../shared/figure';

export interface Param { id: string; min: number; max: number; usual: number }

type Engine = typeof import('untitled-pixi-live2d-engine/cubism');
type Model = InstanceType<Engine['Live2DModel']>;
type Inner = InstanceType<Engine['CubismInternalModel']>;

/** Why nothing can be drawn, where that is known. */
export class Trouble extends Error {
  readonly kind: 'core' | 'webgl';
  constructor(kind: 'core' | 'webgl', message: string) { super(message); this.kind = kind; }
}

const PATIENCE = 20_000;
/**
 * Live2D's part starts on its own time after it is loaded. The drawing part waits for it a fifth of a second only, and
 * once that was too short it never tries again.
 */
async function coreReady(): Promise<void> {
  let last: unknown = 'no answer';
  for (const from = performance.now(); performance.now() - from < PATIENCE;) {
    try {
      const v = (globalThis as unknown as { Live2DCubismCore?: { Version: { csmGetVersion: () => number } } }).Live2DCubismCore?.Version.csmGetVersion();
      if (typeof v === 'number' && v > 0) return;
    } catch (e) { last = e; }
    await new Promise((ok) => setTimeout(ok, 15));
  }
  throw new Trouble('core', `Cubism Core does not start: ${last instanceof Error ? last.message : String(last)}`);
}

let engine: Promise<Engine> | null = null;
/** Live2D's own part has to be there before the drawing part is read. */
function begin(): Promise<Engine> {
  engine ??= (async () => {
    await new Promise<void>((ok, no) => {
      const s = document.createElement('script');
      // after a failure it may be another file by now
      s.src = `figure://core/core.js?${Date.now()}`;
      s.onload = () => ok();
      s.onerror = () => no(new Trouble('core', 'Cubism Core cannot be read'));
      document.head.append(s);
    });
    await coreReady();
    loadTextures.config!.preferWorkers = false;
    const e = await import('untitled-pixi-live2d-engine/cubism');
    extensions.add(e.Live2DPlugin);
    return e;
  })().catch((e: unknown) => { engine = null; throw e; });
  return engine;
}

interface Layer { parts: FacePart[]; weight: number; on: boolean }
const FADE = 0.3;

/** One Live2D model on one canvas. */
export class Stage {
  params: Param[] = [];
  mouthFound: string | null = null;
  private readonly app = new Application();
  private started: Promise<void> | null = null;
  /** Told how much room the shown part of the model takes, in its own units. */
  onShape: ((id: string, width: number, height: number) => void) | null = null;
  private readonly box: HTMLElement;
  private readonly edge: { top: number; side: number };
  private outline: Outline | null = null;
  private readonly watcher: ResizeObserver;
  private model: Model | null = null;
  private figure: Figure | null = null;
  private set: FigureSettings | null = null;
  private frame = { x: 0, y: 0, width: 1, height: 1 };
  private faces: FacePart[][] = [];
  private layers = new Map<number, Layer>();
  private mood: Mood = '平常';
  private passing: { face: number; until: number } | null = null;
  private extras = new Set<number>();
  /** What the movement under way leads to. */
  private after: (() => void) | null = null;
  private acting = false;
  /** Seconds left of going back to how the model stood at first. */
  private settling = 0;
  private idling = false;
  private idleAt = 0;
  private lastIdle = -1;
  private index = new Map<string, number>();
  private kept: { breath: unknown; physics: unknown } = { breath: undefined, physics: undefined };
  private mouthGoal = 0;
  private mouthNow = 0;
  private clock = 0;
  private blinkAt = 2;
  private lively = false;
  private gone = false;
  private turn = 0;

  /** `edge` is room around the model where only what swings out is drawn. */
  constructor(box: HTMLElement, edge = { top: 0, side: 0 }) {
    this.box = box;
    this.edge = edge;
    this.watcher = new ResizeObserver(() => this.fit());
  }

  private start(): Promise<void> {
    this.started ??= (async () => {
      await this.app.init({ backgroundAlpha: 0, antialias: true, preference: 'webgl', autoDensity: true, resolution: window.devicePixelRatio, width: this.box.clientWidth || 1, height: this.box.clientHeight || 1 });
      if (this.gone) { this.app.destroy(true); return; }
      if (this.app.renderer.type !== RendererType.WEBGL) throw new Trouble('webgl', 'no WebGL');
      this.app.canvas.style.display = 'block';
      this.box.append(this.app.canvas);
      this.watcher.observe(this.box);
      this.pace();
    })();
    return this.started;
  }

  async show(figure: Figure, set: FigureSettings): Promise<void> {
    const turn = ++this.turn;
    const e = await begin();
    await this.start();
    if (this.gone || turn !== this.turn) return;
    this.clear();
    const base = `figure://${figure.id}/`;
    const get = async (name: string): Promise<unknown> => (await fetch(base + name)).json();
    const settings = await get('model3.json') as Record<string, unknown>;
    const faces = await Promise.all(figure.faces.map(async (f) => { try { return readFace(await get(`face${f.id}.exp3.json`)); } catch { return []; } }));
    const model = await e.Live2DModel.from({ ...settings, url: `${base}model3.json` }, { ticker: this.app.ticker, autoHitTest: false, autoFocus: false, eyeBlink: false, idleMotionGroup: 'none', textureOptions: { lod: 'full' } });
    if (this.gone || turn !== this.turn) { model.destroy(); return; }
    const inner = model.internalModel as unknown as Inner;
    this.model = model;
    this.figure = figure;
    this.faces = faces;
    this.kept = { breath: inner.breath, physics: inner.physics };
    const core = inner.coreModel.getModel().parameters;
    this.index = new Map(core.ids.map((id, i) => [id, i]));
    this.params = core.ids.map((id, i) => ({ id, min: core.minimumValues[i]!, max: core.maximumValues[i]!, usual: core.defaultValues[i]! }));
    this.mouthFound = findMouth(core.ids, figure.names);
    inner.on('beforeModelUpdate', () => this.touch(inner));
    inner.motionManager.on('motionFinish', () => this.ended());
    // the engine would start the next one at once; here they take turns with standing still
    (inner.motionManager.groups as { idle: string }).idle = 'none';
    this.idleAt = this.clock + 1;
    this.app.stage.addChild(model);
    this.set = set;
    this.outline = this.measure(model, inner);
    this.apply(set);
  }

  private clear(): void {
    this.model?.destroy();
    this.model = null;
    this.layers.clear();
    this.extras.clear();
    this.passing = null;
    this.after = null;
    this.acting = false;
    this.idling = false;
    this.settling = 0;
    this.params = [];
  }

  /**
   * Finds what is really drawn by drawing it once and looking at the picture. The model's own canvas has empty margins,
   * and many models carry invisible pieces far outside of themselves, so neither says how big she is.
   */
  private measure(model: Model, inner: Inner): Outline {
    const d = inner.coreModel.getModel().drawables;
    const [cw, ch] = [inner.originalWidth, inner.originalHeight];
    let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < d.count; i++) {
      if (d.opacities[i]! < 0.01 || !(d.dynamicFlags[i]! & 1)) continue;
      const v = inner.getDrawableVertices(i);
      for (let k = 0; k < v.length; k += 2) { l = Math.min(l, v[k]!); r = Math.max(r, v[k]!); t = Math.min(t, v[k + 1]!); b = Math.max(b, v[k + 1]!); }
    }
    // room for a model that reaches past its canvas, but not for pieces parked a mile away
    [l, t, r, b] = r > l && b > t ? [Math.max(l, -cw), Math.max(t, -ch), Math.min(r, 2 * cw), Math.min(b, 2 * ch)] : [0, 0, cw, ch];
    // turned heads need room too
    const [mx, my] = [(r - l) * 0.05, (b - t) * 0.05];
    [l, t, r, b] = [l - mx, t - my, r + mx, b + my];
    const px = 640 / Math.max(r - l, b - t);
    const [w, h] = [Math.max(1, Math.ceil((r - l) * px)), Math.max(1, Math.ceil((b - t) * px))];
    const before = this.app.renderer.resolution;
    this.app.renderer.resolution = 1;
    this.app.renderer.resize(w, h);
    model.scale.set((px * inner.originalWidth) / inner.width);
    model.position.set(-l * px, -t * px);
    const gl = (this.app.renderer as unknown as { gl: WebGL2RenderingContext }).gl;
    const data = new Uint8Array(w * h * 4);
    const lines: Outline['lines'] = Array.from({ length: h }, () => null);
    const poses: [number, number][] = this.set?.look ? [[0, 0], [-0.8, 0], [0.8, 0], [0, 0.8], [0, -0.8]] : [[0, 0]];
    for (const [x, y] of poses) {
      inner.focusController.focus(x, y, true);
      model.update(16);
      this.app.renderer.render(this.app.stage);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
      for (let row = 0; row < h; row++) {
        // the picture is read from the bottom up
        const start = (h - 1 - row) * w * 4;
        let a = 0;
        while (a < w && data[start + a * 4 + 3]! < 24) a++;
        if (a === w) continue;
        let z = w - 1;
        while (data[start + z * 4 + 3]! < 24) z--;
        const line = lines[row] ??= [Infinity, -Infinity];
        line[0] = Math.min(line[0], l + a / px);
        line[1] = Math.max(line[1], l + (z + 1) / px);
      }
    }
    inner.focusController.focus(0, 0, true);
    this.app.renderer.resolution = before;
    return lines.some(Boolean) ? { top: t, step: 1 / px, lines } : { top: 0, step: ch, lines: [[0, cw]] };
  }

  apply(set: FigureSettings): void {
    const before = this.set;
    this.set = set;
    if (!this.model) return;
    const inner = this.model.internalModel as unknown as { breath: unknown; physics: unknown; motionManager: { stopAllMotions: () => void } };
    inner.breath = set.breath ? this.kept.breath : undefined;
    inner.physics = set.physics ? this.kept.physics : undefined;
    if (!set.idle && this.idling) { inner.motionManager.stopAllMotions(); this.idling = false; this.settling = 1; }
    if (!this.idling && before && before.rest !== set.rest) this.idleAt = Math.min(this.idleAt, this.clock + set.rest);
    if (!set.look && before?.look) this.look(0, 0, true);
    this.wearFaces();
    this.frameUp();
    this.fit();
  }

  /** Settles which part of the model the window is for. */
  private frameUp(): void {
    if (!this.outline || !this.set || !this.figure) return;
    this.frame = boxOf(this.outline, this.set.show) ?? this.frame;
    this.onShape?.(this.figure.id, this.frame.width, this.frame.height);
  }

  private fit(): void {
    const { model, set, frame: f } = this;
    const [w, h] = [this.box.clientWidth, this.box.clientHeight];
    if (!w || !h) return;
    if (this.app.renderer.resolution !== window.devicePixelRatio) this.app.renderer.resolution = window.devicePixelRatio;
    this.app.renderer.resize(w, h);
    if (!model || !set) return;
    const inner = model.internalModel;
    const { top, side } = this.edge;
    const room = Math.max(1, h - top);
    // the window is cut to her shape, so both sides agree except while it is being changed
    const scale = Math.min(Math.max(1, w - 2 * side) / f.width, room / f.height);
    // the model's own layout may already scale it; what counts is a canvas unit on the screen
    model.scale.set((scale * inner.originalWidth) / inner.width);
    model.position.set(w / 2 - (f.x + f.width / 2) * scale, h - (f.y + f.height) * scale);
  }

  /** Runs once per picture, after movement and physics and before the model is drawn. */
  private touch(inner: Inner): void {
    const s = this.set;
    if (!s) return;
    const dt = Math.min(0.1, this.app.ticker.deltaMS / 1000);
    this.clock += dt;
    if (this.passing && this.clock > this.passing.until) { this.passing = null; this.wearFaces(); }
    if (s.idle && !this.idling && !this.acting && this.clock >= this.idleAt) this.idleOn();
    const p = inner.coreModel.getModel().parameters;
    if (this.settling > 0) {
      // a movement leaves its last pose behind, and the ones played while waiting do not touch every part of it
      const back = Math.min(1, dt / this.settling * 2);
      this.settling -= dt;
      const saved = (inner.coreModel as unknown as { _savedParameters: { at: (i: number) => number; set: (i: number, v: number) => void } })._savedParameters;
      for (let i = 0; i < p.count; i++) { const v = saved.at(i); saved.set(i, this.settling > 0 ? v + (p.defaultValues[i]! - v) * back : p.defaultValues[i]!); }
    }
    const change = (id: string, fn: (v: number) => number) => { const i = this.index.get(id); if (i !== undefined) p.values[i] = Math.min(p.maximumValues[i]!, Math.max(p.minimumValues[i]!, fn(p.values[i]!))); };
    for (const [id, l] of this.layers) {
      l.weight = Math.min(1, Math.max(0, l.weight + (l.on ? dt : -dt) / FADE));
      if (!l.on && l.weight === 0) { this.layers.delete(id); continue; }
      const eased = l.weight * l.weight * (3 - 2 * l.weight);
      for (const part of l.parts) change(part.id, (v) => blend(v, part, eased));
    }
    if (s.blink) {
      if (this.clock > this.blinkAt + 0.3) this.blinkAt = this.clock + s.blinkEvery * (0.5 + Math.random());
      const open = lids(this.clock - this.blinkAt);
      if (open < 1) for (const id of ['ParamEyeLOpen', 'ParamEyeROpen', 'PARAM_EYE_L_OPEN', 'PARAM_EYE_R_OPEN']) change(id, (v) => v * open);
    }
    this.mouthNow += (this.mouthGoal - this.mouthNow) * Math.min(1, dt * 22);
    const mouth = s.mouth ?? this.mouthFound;
    if (mouth && this.mouthNow > 0.01) { const i = this.index.get(mouth); if (i !== undefined) change(mouth, (v) => Math.max(v, this.mouthNow * (s.mouthBy / 100) * p.maximumValues[i]!)); }
    for (const [id, v] of Object.entries(s.held)) change(id, () => v);
  }

  private wearFaces(): void {
    const s = this.set;
    if (!s) return;
    const want = new Set([s.worn, ...this.extras, this.passing?.face ?? s.moods[this.mood]].filter((f): f is number => f !== null && !!this.faces[f]));
    for (const [id, l] of this.layers) l.on = want.has(id);
    for (const id of want) if (!this.layers.has(id)) this.layers.set(id, { parts: this.faces[id]!, weight: 0, on: true });
  }

  /** A movement came to its end. */
  private ended(): void {
    const rest = this.set?.rest ?? 0;
    // not to the second, or she would look like clockwork
    this.idleAt = this.clock + rest * (0.75 + Math.random() * 0.5);
    if (this.acting) {
      this.acting = false;
      const go = this.after;
      this.after = null;
      if (go) go(); else this.settling = 0.8;
    } else if (this.idling) { this.idling = false; if (rest > 0) this.settling = 1.2; }
  }

  private idleOn(): void {
    const count = this.figure?.idles ?? 0;
    if (!this.model || !count) return;
    // never the same one twice in a row, if there is another
    let i = Math.floor(Math.random() * (count > 1 && this.lastIdle >= 0 ? count - 1 : count));
    if (count > 1 && this.lastIdle >= 0 && i >= this.lastIdle) i++;
    this.lastIdle = i;
    this.idling = true;
    this.settling = 0;
    void this.model.motion('Idle', i, 3, { loop: false }).then((ok) => { if (!ok && this.idling) { this.idling = false; this.idleAt = this.clock + 2; } });
  }

  feel(mood: Mood): void { this.mood = mood; this.passing = null; this.wearFaces(); }

  /** Shows one face for a few seconds. */
  tryFace(face: number): void { this.passing = { face, until: this.clock + 4 }; this.wearFaces(); }

  play(id: number | null, depth = 0): void {
    const a = this.figure?.actions.find((x) => x.id === id);
    if (!a || !this.model || depth > 4) return;
    if (a.face !== null) {
      if (a.face === this.set?.moods.平常) { this.extras.clear(); this.passing = null; }
      // a face without a movement is put on by one click and taken off by the next
      else if (a.motion === null) { if (!this.extras.delete(a.face)) this.extras.add(a.face); } else this.passing = { face: a.face, until: this.clock + 5 };
      this.wearFaces();
    }
    if (a.motion === null) return;
    this.after = a.next === null ? null : () => this.play(a.next, depth + 1);
    this.acting = true;
    this.idling = false;
    this.settling = 0;
    void this.model.motion('Act', a.motion, 3, { loop: false });
  }

  /** -1 to 1 from the middle to the edge. */
  look(x: number, y: number, always = false): void {
    const s = this.set;
    if (!this.model || !s || (!s.look && !always)) return;
    const by = s.lookBy / 100;
    // far away the gaze goes less far, so it never hangs at the edge all day
    const soft = (v: number) => Math.tanh(v * 0.7) * by;
    this.model.internalModel.focusController.focus(Math.max(-1, Math.min(1, soft(x))), Math.max(-1, Math.min(1, soft(-y))));
  }

  mouth(open: number): void { this.mouthGoal = open; }

  /** The clickable part under a point of the canvas. */
  at(x: number, y: number): string | null {
    const hit = this.model?.hitTest(x, y) ?? [];
    return this.figure?.spots.find((s) => hit.includes(s.id))?.id ?? null;
  }
  click(x: number, y: number): boolean {
    const id = this.at(x, y);
    const spot = this.figure?.spots.find((s) => s.id === id);
    if (!spot) return false;
    const own = this.set?.spots[spot.id];
    this.play(own === undefined ? spot.action : own);
    return true;
  }

  /** Full speed while something happens; half of it otherwise, since the window stays open all day. */
  pace(lively = this.lively): void { this.lively = lively; if (this.app.ticker) this.app.ticker.maxFPS = lively ? 60 : 30; }

  destroy(): void {
    this.gone = true;
    this.watcher.disconnect();
    if (this.app.renderer) { this.clear(); this.app.destroy(true); }
  }
}
