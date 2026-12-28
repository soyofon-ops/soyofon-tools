import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { TRAY } from '../../shared/keys';
import { clock, RAID } from '../../shared/rotation/engine';
import { skillsOf } from '../../shared/rotation/file';
import { JOBS } from '../../shared/rotation/jobs';
import type { HitKind, RotationFile } from '../../shared/rotation/types';
import { notesBetween, place, trackLayout, trackWidthOf, tuneOf } from '../../shared/track';
import type { MonitorView } from '../../shared/monitor';
import type { AppState, TrackKey, TrackSettings } from '../../shared/types';
import type { Moment } from '../../preload';
import '@fontsource/oxanium/latin-600.css';
import star from '../clock/art/star.webp';
import trail from '../clock/art/trail0.webp';
import { SkillIcon, Skills } from '../rotation/SkillIcon';
import { Icon } from '../ui/Icon';
import './track.css';

const HIT: Record<HitKind, string> = { aoe: '全體攻擊', tank: '死刑', away: '打不到王' };
/** The moving strip is measured from the last full minute, so its numbers stay small however long it runs. */
const PIECE = 60;

/** The play head as this window knows it: a moment, and when that was on this window's own steady clock. */
interface Head extends Moment { at: number }
const timeOf = (h: Head, now: number) => (h.running ? Math.min(h.t + (now - h.at) / 1000, h.gate ?? Infinity) : h.t);

/** What the monitor said last, and when that was. */
type Watch = MonitorView & { at: number };

function useHead(): Head {
  const [head, setHead] = useState<Head>({ t: -5, at: 0, running: false, gate: null });
  useEffect(() => {
    let turn = 0;
    // asking several times and keeping the quickest answer leaves out the delay of the message itself
    const measure = async () => {
      const mine = ++turn;
      let best: { took: number; head: Head } | null = null;
      for (let i = 0; i < 5; i++) {
        const from = performance.now();
        const m: Moment = await window.api.track.sync();
        const to = performance.now();
        if (mine !== turn) return;
        if (!best || to - from < best.took) best = { took: to - from, head: { ...m, at: (from + to) / 2 } };
      }
      const sure = best!.head;
      setHead((old) => (old.running === sure.running && old.gate === sure.gate && Math.abs(timeOf(old, sure.at) - sure.t) < 0.002 ? old : sure));
    };
    const off = window.api.track.onMoved((m) => { setHead({ ...m, at: performance.now() }); void measure(); });
    void measure();
    const again = setInterval(() => void measure(), 20000);
    return () => { off(); clearInterval(again); turn = -1; };
  }, []);
  return head;
}

function beep(): void {
  const c = (beep.context ??= new AudioContext());
  void c.resume();
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime;
  o.frequency.value = 660;
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + 0.2);
}
beep.context = undefined as AudioContext | undefined;

/** The next GCD as one tile without a plan: it rolls in while the cooldown runs, then lies in the box until it is pressed. */
function freeHead(w: Watch | null): { head: Head; due: number | null } {
  if (w?.phase === 'spinning' && w.endsIn !== null) { const due = (w.at + w.endsIn * 1000) / 1000; return { head: { t: w.at / 1000, at: w.at, running: true, gate: due }, due }; }
  const lying = !!w && ['wait', 'late', 'busy', 'rest'].includes(w.phase);
  return { head: { t: 0, at: 0, running: false, gate: null }, due: lying ? 0 : null };
}

const Plain = () => <i className="plain" />;

function Track() {
  const [app, setApp] = useState<AppState | null>(null);
  const [file, setFile] = useState<RotationFile | null>(null);
  const [pictures, setPictures] = useState<Record<string, Record<string, string>>>({});
  const [inner, setInner] = useState(window.innerWidth);
  const [held, setHeld] = useState<number | null>(null);
  const [hover, setHover] = useState({ on: false, low: false });
  const [watch, setWatch] = useState<Watch | null>(null);
  const planHead = useHead();
  const lanes = useRef<HTMLDivElement>(null);
  const [, wake] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLImageElement>(null);
  const burst = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void window.api.getState().then(setApp);
    void window.api.track.load().then((r) => { setFile(r.file); setPictures(r.pictures); });
    const size = () => setInner(window.innerWidth);
    window.addEventListener('resize', size);
    const hear = (v: MonitorView) => setWatch({ ...v, at: performance.now() });
    void window.api.getMonitor().then(hear);
    const off = [window.api.onMonitor(hear), window.api.onState(setApp), window.api.track.onFile(setFile), window.api.track.onPictures(setPictures), window.api.float.onWidth(setHeld), window.api.float.onHover(setHover)];
    return () => { off.forEach((f) => f()); window.removeEventListener('resize', size); };
  }, []);

  const mode = app?.track.mode ?? 'plan';
  const free = mode === 'free';
  const alone = useMemo(() => freeHead(watch), [watch]);
  const head = free ? alone.head : planHead;
  const tune = useMemo(() => (file ? tuneOf(file, mode) : null), [file, mode]);
  const shared = useMemo(() => { const job = JOBS[file?.job ?? 'whitemage']!; return { skills: skillsOf(job, file?.edits[job.id]), pictures: pictures[job.id] ?? {} }; }, [file, pictures]);
  const speed = app?.track.speed ?? 1;
  const boss = !!file?.view.boss && mode === 'plan';
  const l = trackLayout(held ?? trackWidthOf(inner), boss);
  const pps = l.pace * speed;

  const t = timeOf(head, performance.now());
  const waiting = head.running && head.gate !== null && t >= head.gate;
  const anchor = Math.floor(t / PIECE) * PIECE;
  // stopped right on a note, it stays in the box
  const still = !head.running || waiting;
  const count = watch?.stats.count ?? 0;
  const notes = free ? (alone.due === null ? [] : [{ key: count, id: '', t: alone.due, big: true, cast: 0 }]) : tune ? notesBetween(tune, still ? t - 0.01 : t, t + (l.track.width - l.hit) / pps + 2.5) : [];
  const last = free ? (count && watch?.phase === 'spinning' ? { key: count, id: '', big: true } : undefined) : tune ? notesBetween(tune, t - 0.2, still ? t - 0.01 : t).at(-1) : undefined;

  // draw again only when something changes: the next note reaches the box, or the next second begins
  useEffect(() => {
    if (!tune || !head.running || waiting) return;
    const now = timeOf(head, performance.now());
    const next = Math.min(notes[0]?.t ?? Infinity, Math.floor(now) + 1, head.gate ?? Infinity);
    const timer = setTimeout(() => wake((n) => n + 1), Math.max(1, (next - now) * 1000 + 1));
    return () => clearTimeout(timer);
  });

  // the seconds that a late GCD costs count up in tenths
  const late = watch?.phase === 'late';
  const tag = watch?.tag && watch.phase !== 'late' && performance.now() - watch.at < 1600 ? watch.tag : null;
  useEffect(() => {
    if (!late && !tag) return;
    const timer = setInterval(() => wake((n) => n + 1), 100);
    return () => clearInterval(timer);
  }, [late, !!tag]);

  // the warning: a shake as long as it is late, a sound once
  const shake = app?.monitor.shake;
  const sound = app?.monitor.sound;
  useEffect(() => {
    if (!late) return;
    if (sound) beep();
    if (!shake || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const x = [0, -7, 7, -6, 6, -4, 3, 0];
    const a = lanes.current?.animate([...x.map((v, i) => ({ transform: `translateX(${v}px)`, offset: i * 0.075 })), { transform: 'translateX(0)', offset: 1 }], { duration: 640, iterations: Infinity });
    return () => a?.cancel();
  }, [late, shake, sound]);

  // one steady movement on the graphics card, tied to the start time and not to counted frames
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const from = -PIECE;
    // it comes to rest at the GCD it has to wait for
    const to = head.running && head.gate !== null ? Math.min(2 * PIECE, head.gate - anchor) : 2 * PIECE;
    const a = el.animate([{ transform: `translateX(${l.hit - from * pps}px)` }, { transform: `translateX(${l.hit - to * pps}px)` }], { duration: (to - from) * 1000, fill: 'both' });
    if (head.running) a.startTime = head.at - (head.t - anchor - from) * 1000;
    else { a.pause(); a.currentTime = (head.t - anchor - from) * 1000; }
    return () => a.cancel();
  }, [head, anchor, pps, l.hit, !!tune, !!app]);

  // a note that has just reached the box bursts there
  const burned = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!last || (!head.running && !free) || burned.current === last.key) return;
    burned.current = last.key;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const z = 'part' in last && last.part ? 0.46 : last.big ? 1 : 0.65;
    burst.current?.animate([{ opacity: 1, transform: `scale(${z})` }, { opacity: 0.9, transform: `scale(${z * 1.18})`, offset: 0.35 }, { opacity: 0, transform: `scale(${z * 1.5})` }], { duration: last.big ? 420 : 300, easing: 'ease-out' });
    flash.current?.animate([{ opacity: last.big ? 1 : 0.7, transform: `scale(${z * 0.7})` }, { opacity: 0, transform: `scale(${z * 1.15})` }], { duration: last.big ? 520 : 340, easing: 'ease-out' });
  });

  if (!app || !file || !tune) return null;
  const s = app.track;
  const set = (patch: Partial<TrackSettings>) => window.api.send({ type: 'track.set', patch });
  const act = (action: TrackKey) => window.api.send({ type: 'track.do', action });
  const grab = (kind: 'move' | 'resize') => (e: React.PointerEvent) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); window.api.float.drag(kind); };
  const drop = () => window.api.float.drop();

  const { round, at } = place(tune, t);
  const top = l.heading + l.boss;
  const middle = top + l.lane / 2;
  const box = l.gcd + 12;
  const spot = (size: number): CSSProperties => ({ left: l.hit - size / 2, top: middle - size / 2, width: size, height: size });
  const over = !tune.repeats && t >= tune.length;

  // ---- heading
  const w = (((at - RAID.first) % RAID.every) + RAID.every) % RAID.every;
  const inRaid = at >= RAID.first && w < RAID.lasts;
  const raid = !file.view.raid ? '' : at < 0 ? '' : inRaid ? `團輔爆發，剩 ${Math.ceil(RAID.lasts - w)} 秒` : `離團輔爆發 ${clock(Math.ceil(at < RAID.first ? RAID.first - at : RAID.every - w))}`;
  const coming = boss ? tune.hits.find((h) => h.t + h.d > at) : undefined;
  const attack = coming ? `${coming.name || HIT[coming.kind]}${coming.t <= at ? `，還有 ${Math.ceil(coming.t + coming.d - at)} 秒` : `，${Math.ceil(coming.t - at)} 秒後`}` : '';
  const beat = tune.starts.findLastIndex((x) => x <= at + 0.02);
  const number = free ? (watch?.lastGcd ? watch.lastGcd.toFixed(2) : 'GCD') : t < 0 ? `-${Math.ceil(-t - 1e-6)}` : tune.repeats ? `第 ${round + 1} 輪` : clock(Math.min(at, tune.length));
  const since = watch ? watch.late + (performance.now() - watch.at) / 1000 : 0;
  const alarm = late ? `慢了 ${since.toFixed(1)} 秒` : tag ? `慢了 ${tag.late.toFixed(2)} 秒${!free && app.monitor.follow ? '，後面已接上' : ''}` : '';
  const seen = !watch || watch.phase === 'off' ? (free ? '打開 GCD 監控才看得到' : '') : !app.region ? '還沒框選圖示' : app.regionProblem ? app.regionProblem : watch.phase === 'covered' ? '看不到圖示' : watch.phase === 'searching' ? (free || waiting ? '等你按第一下' : '') : watch.phase === 'rest' && (free || waiting) ? '停手中，按下一招就接上' : '';
  const score = watch && watch.phase !== 'off' && watch.stats.slow ? `，慢了 ${watch.stats.slow} 次，共 ${watch.stats.lost.toFixed(1)} 秒` : '';
  const status = free ? (seen || (watch?.phase === 'busy' ? '現在不能按' : count ? `跟得上${score.replace('，', '，這場')}` : '等你按第一下')) : !head.running ? (over || t <= 0 ? '準備好了' : '暫停中') : t < 0 ? '準備開打' : over ? `這份軸打完了${score}` : seen;
  const red = late && app.monitor.red;
  const wide = l.track.width >= 640;

  return (
    <Skills.Provider value={shared}>
      <div className={s.darkText ? 'stage day' : 'stage'}>
        {hover.on && <div className="frame" style={{ left: l.frame.x, top: l.frame.y, width: l.frame.width, height: l.frame.height }} onPointerDown={grab('move')} onLostPointerCapture={drop} />}
        <div className="track" role="img" aria-label={`浮動軸，${number}`} style={{ left: l.track.x, top: l.track.y, width: l.track.width, height: l.track.height, opacity: s.opacity / 100 }}>
          <div className={red || alarm ? 'heading alarm' : 'heading'} style={{ left: l.hit - box / 2, height: l.heading, fontSize: Math.round(l.heading * 0.34), gap: Math.round(l.heading * 0.26) }}>
            <b style={{ fontSize: Math.round(l.heading * (tune.repeats && t >= 0 ? 0.52 : 0.7)) }}>{number}</b>
            {alarm ? <span className="late" role="alert">{alarm}</span> : status ? <span>{status}</span> : tune.repeats
              ? (tune.starts.length <= (wide ? 24 : 14) ? <span className="dots">{tune.starts.map((_, i) => <i key={i} className={i === beat ? 'now' : i < beat ? 'done' : ''} />)}</span> : <span>{beat + 1} / {tune.starts.length}</span>)
              : <>{attack && <span className="attack">{attack}</span>}{raid && (wide || !attack) && <span className={inRaid ? 'raid' : ''}>{raid}</span>}</>}
          </div>
          <div className={red ? 'shaker red' : 'shaker'} ref={lanes}>
          <div className="lanes">
            <div className="floor" style={{ top, height: l.lane }} />
            <img src={trail} alt="" style={{ left: -l.hit * 0.5, top: middle - l.lane * 0.75, width: l.hit * 1.5, height: l.lane * 1.5 }} />
            <div className="strip" ref={strip}>
              {boss && tune.hits.filter((h) => h.t + h.d > t && h.t < t + 30).map((h, i) => <div key={`h${i}-${h.t}`} className={`hit ${h.kind}`} style={{ left: (h.t - anchor) * pps, top: l.heading, width: h.d * pps, height: l.boss - 8 }}>{h.name || HIT[h.kind]}</div>)}
              {notes.map((n) => { const size = n.part ? Math.round(l.ability * 0.72) : n.big ? l.gcd : l.ability; return (
                <div key={n.key} className="note" style={{ transform: `translateX(${(n.t - anchor) * pps}px)`, top, height: l.lane, zIndex: n.big ? 0 : 1 }}>
                  {n.big && <u />}
                  {n.cast > 0 && <s style={{ width: n.cast * pps }} />}
                  <span style={{ left: -size / 2, top: (l.lane - size) / 2, width: size, height: size }}>{n.id ? <SkillIcon id={n.id} /> : <Plain />}</span>
                </div>); })}
            </div>
          </div>
          <div className="target" style={{ ...spot(box), borderRadius: box * 0.24 }} />
          <img ref={flash} className="flash" src={star} alt="" style={spot(l.gcd * 3.4)} />
          <div ref={burst} className="burst" style={spot(l.gcd)}>{last && (last.id ? <SkillIcon id={last.id} /> : <Plain />)}</div>
          </div>
        </div>
        {hover.on && <>
          <div className="tools" role="toolbar" aria-label="浮動軸" style={{ right: `calc(100% - ${l.frame.x + l.frame.width}px)`, top: hover.low ? l.frame.y + 4 : 0 }}>
            {!free && <>
            <button className="go" aria-label={head.running ? '暫停' : '開始'} title={head.running ? '暫停' : '開始'} onClick={() => act('toggle')}><Icon name={head.running ? 'pause' : 'play'} /></button>
            <button aria-label="從頭開始" title="從頭開始" onClick={() => act('restart')}><Icon name="again" /></button>
            <button aria-label="對齊到現在的 GCD" title="打慢了，對齊到現在的 GCD" onClick={() => act('align')}><Icon name="sync" /></button>
            <button aria-label="練習循環" aria-pressed={s.mode === 'practice'} title="練習循環：一直重播循環那一段" onClick={() => set({ mode: s.mode === 'practice' ? 'plan' : 'practice' })}><Icon name="loop" /></button>
            </>}
            <button aria-label="GCD 監控" aria-pressed={app.monitor.on} title="GCD 監控：慢了就警告" onClick={() => window.api.send({ type: 'monitor.set', patch: { on: !app.monitor.on } })}><Icon name="eye" /></button>
            <div className="speed" role="group" aria-label="流速">
              <button aria-label="流速慢一點" disabled={s.speed <= 0.5} onClick={() => set({ speed: s.speed - 0.1 })}><Icon name="minus" size={16} /></button>
              <span>流速 {s.speed.toFixed(1)}</span>
              <button aria-label="流速快一點" disabled={s.speed >= 2} onClick={() => set({ speed: s.speed + 0.1 })}><Icon name="plus" size={16} /></button>
            </div>
            <button aria-label="鎖定位置" title={`鎖定，滑鼠會穿透。從${TRAY}解鎖`} onClick={() => set({ locked: true })}><Icon name="unlocked" /></button>
            <button aria-label="收起浮動軸" title="收起浮動軸" onClick={() => set({ visible: false })}><Icon name="close" /></button>
          </div>
          <div className="corner" title="拉這裡縮放" style={{ left: l.frame.x + l.frame.width - 22, top: l.frame.y + l.frame.height - 22 }} onPointerDown={grab('resize')} onLostPointerCapture={drop} />
        </>}
      </div>
    </Skills.Provider>
  );
}

createRoot(document.getElementById('root')!).render(<Track />);
