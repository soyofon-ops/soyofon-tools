import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LOCK_KEYS, TRAY } from '../../shared/keys';
import { TOOLBAR } from '../../shared/clock-layout';
import { cleanRatio, figureLayoutOf, toolsPlace, USUAL_RATIO } from '../../shared/figure-layout';
import { Speaker } from '../../shared/speaker';
import { SHAKE } from '../../shared/geometry';
import type { Desk } from '../../shared/secretary';
import type { AppState, FigureWindow } from '../../shared/types';
import '../fonts';
import { Icon } from '../ui/Icon';
import '../clock/window.css';
import './figure.css';
import type { Stage } from './stage';
import { useStage } from './useStage';

/** Two soft notes, like a small bell. */
function chime(): void {
  const c = new AudioContext();
  [880, 1318.5].forEach((hz, i) => {
    const at = c.currentTime + 0.03 + i * 0.17;
    const [tone, loud] = [c.createOscillator(), c.createGain()];
    tone.frequency.value = hz;
    loud.gain.setValueAtTime(0, at);
    loud.gain.linearRampToValueAtTime(0.16, at + 0.012);
    loud.gain.exponentialRampToValueAtTime(0.0005, at + 1.1);
    tone.connect(loud).connect(c.destination);
    tone.start(at);
    tone.stop(at + 1.15);
  });
  setTimeout(() => void c.close(), 1800);
}

/** Keeps time for what she says: the bubble's words and her mouth go by the same clock. */
function useWords(stage: Stage | null) {
  const now = useRef(stage);
  now.current = stage;
  useEffect(() => {
    const s = new Speaker();
    let last = performance.now();
    let sent = '';
    const off = [
      window.api.desk.onCue((c) => {
        if (c.type === 'mood') now.current?.feel(c.mood);
        else if (c.type === 'begin') s.begin();
        else if (c.type === 'said') s.say(c.texts);
        else if (c.type === 'pictures') s.pictures(c.files);
        else if (c.type === 'works') s.work(c.works);
        else if (c.type === 'ask') s.question(c.ask ? c.ask.questions[0]!.question : null);
        else if (c.type === 'end') s.end();
        else if (c.type === 'chime') chime();
        else s.clear();
      }),
      window.api.bubble.onNext(() => { if (!s.next()) window.api.send({ type: 'secretary.talk' }); }),
      window.api.bubble.onHold((on) => { s.hold = on; }),
      window.api.bubble.onStay((on) => s.stay(on)),
    ];
    const timer = setInterval(() => {
      const t = performance.now();
      const { bubble, mouth, finished } = s.tick(Math.min(1, (t - last) / 1000));
      last = t;
      now.current?.mouth(mouth);
      now.current?.pace(bubble.kind !== 'none');
      if (finished) now.current?.feel('平常');
      const key = JSON.stringify(bubble);
      if (key !== sent) { sent = key; window.api.bubble.show(bubble); }
    }, 45);
    return () => { off.forEach((f) => f()); clearInterval(timer); };
  }, []);
}

// she may swing out over the room above and beside the frame
const ROOM = { top: TOOLBAR, side: 0 };
const measured = (id: string, width: number, height: number) => window.api.desk.do({ type: 'shape', id, width, height });

function Secretary() {
  const [app, setApp] = useState<AppState | null>(null);
  const [desk, setDesk] = useState<Desk | null>(null);
  const [inner, setInner] = useState(window.innerHeight);
  const [hover, setHover] = useState<{ on: boolean; low: boolean }>({ on: false, low: false });
  const [pointing, setPointing] = useState(false);
  const { box, stage, state, why } = useStage(desk, ROOM, measured);
  useWords(stage);
  // where she stands decides where the buttons go
  const [, moved] = useState(0);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  useEffect(() => {
    void window.api.getState().then(setApp);
    void window.api.desk.load().then(setDesk);
    const size = () => setInner(window.innerHeight);
    window.addEventListener('resize', size);
    const off = [window.api.onState(setApp), window.api.desk.on(setDesk), window.api.float.onHover(setHover)];
    return () => { off.forEach((f) => f()); window.removeEventListener('resize', size); };
  }, []);
  useEffect(() => (stage ? window.api.desk.onEyes((p) => stage.look(p.x, p.y)) : undefined), [stage]);
  if (!app || !desk) return null;

  const w = app.secretary;
  const shape = desk.figures.find((f) => f.id === desk.settings.figure)?.shape;
  const l = figureLayoutOf(inner, shape ? cleanRatio(shape.height / shape.width) : USUAL_RATIO);
  const wide = l.window.width;
  // the buttons keep to the side away from the bubble
  const room = window.screen as Screen & { availLeft?: number };
  const bubbleRight = window.screenX + wide / 2 < (room.availLeft ?? 0) + room.availWidth / 2;
  const edge = room.availLeft ?? 0;
  const seen = { from: Math.max(0, edge - window.screenX), to: Math.min(wide, edge + room.availWidth - window.screenX) };
  const t = toolsPlace(l.frame, seen.from, seen.to, bubbleRight ? 'left' : 'right');
  const set = (patch: Partial<FigureWindow>) => window.api.send({ type: 'secretary.set', patch });
  const talk = () => window.api.send({ type: 'secretary.talk' });
  const name = app.helper.name;
  const grab = (kind: 'move' | 'resize') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (kind === 'move') press.current = { x: e.screenX, y: e.screenY, at: performance.now() };
    window.api.float.drag(kind);
  };
  const spot = (e: React.PointerEvent | React.MouseEvent) => { const r = box.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const release = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    window.api.float.drop();
    setTimeout(() => moved((n) => n + 1), 80);
    // a press that went nowhere was a click on her
    if (p && Math.hypot(e.screenX - p.x, e.screenY - p.y) <= SHAKE && performance.now() - p.at < 1000) {
      stage?.click(...spot(e));
      if (w.tap) window.api.send({ type: 'secretary.speak' });
    }
  };
  return (
    <div className="stage">
      <div ref={box} className="figure" style={{ left: 0, top: 0, width: wide, height: l.frame.y + l.frame.height, opacity: w.opacity / 100 }} />
      {state !== 'ready' && (
        <div className="blank" style={{ left: 10, width: wide - 20, bottom: 20 }}>
          <b>{name}</b>
          <p>{state === 'loading' ? '正在換上模型…' : state === 'failed' ? (why?.kind === 'core' ? 'Live2D 的顯示元件沒有啟動。' : why?.kind === 'webgl' ? '這台電腦的繪圖加速打不開。' : '這個模型打不開。') : desk.figures.length ? '還差 Live2D 的顯示元件。' : '還沒有 Live2D 模型。'}</p>
          {state !== 'loading' && <p className="soft">滑鼠移過來，按人物圖示去設定。</p>}
        </div>
      )}
      {/* there from the start: the mouse only gets here once it rests on her, and a quick click comes with it */}
      {!w.through && <div className={`frame ${hover.on ? '' : 'calm'} ${pointing ? 'spot' : ''} ${w.locked ? 'fixed' : ''}`} style={{ left: l.frame.x, top: l.frame.y, width: l.frame.width, height: l.frame.height }}
        onPointerDown={grab('move')} onPointerUp={release} onLostPointerCapture={() => window.api.float.drop()} onDoubleClick={talk} onPointerMove={(e) => setPointing(!!stage?.at(...spot(e)))} />}
      {hover.on && <>
        <div className={`tools ${t.rows === 2 ? 'two' : ''}`} style={{ left: t.left, top: hover.low ? l.frame.y + 6 : 0, gap: t.gap, '--button': `${t.size}px` } as React.CSSProperties}>
          <button aria-label="說話" title={w.tap ? '打開對話視窗，看完整的對話' : `和${name}說話`} onClick={talk}><Icon name="chat" /></button>
          <button aria-label="模型設定" title="模型設定" onClick={() => window.api.send({ type: 'settings.open', page: 'figure' })}><Icon name="figure" /></button>
          <button aria-label={w.pinned ? '取消置頂' : '永遠置頂'} title={w.pinned ? '取消置頂' : '永遠置頂'} aria-pressed={w.pinned} onClick={() => set({ pinned: !w.pinned })}><Icon name="pin" /></button>
          <button aria-label="固定位置" title={w.locked ? '放開，可以再拖動和縮放' : '固定位置和大小，還是點得到'} aria-pressed={w.locked} onClick={() => set({ locked: !w.locked })}><Icon name={w.locked ? 'locked' : 'unlocked'} /></button>
          <button aria-label="滑鼠穿透" title={`滑鼠穿透，點得到後面的東西。從${TRAY}或 ${LOCK_KEYS} 關掉`} onClick={() => set({ through: true })}><Icon name="through" /></button>
          <button aria-label="隱藏" title={`隱藏，從${TRAY}再打開`} onClick={() => set({ visible: false })}><Icon name="close" /></button>
        </div>
        {!w.locked && <div className="corner" title="拉這裡縮放" style={{ left: Math.round(Math.max(l.frame.x, Math.min(l.frame.x + l.frame.width - Math.min(22, l.frame.width * 0.3), seen.to - 31))), top: l.frame.y + l.frame.height - 22 }} onPointerDown={grab('resize')} onLostPointerCapture={() => window.api.float.drop()} />}
      </>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Secretary />);
