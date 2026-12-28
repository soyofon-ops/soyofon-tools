import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TRAY } from '../../shared/keys';
import { clockWidthOf, layout } from '../../shared/clock-layout';
import type { AppState, ClockSettings } from '../../shared/types';
import { Icon } from '../ui/Icon';
import '../fonts';
import { Clock } from './Clock';
import { useNow } from './useNow';
import './window.css';

function FloatingClock() {
  const now = useNow();
  const [app, setApp] = useState<AppState | null>(null);
  const [inner, setInner] = useState(window.innerWidth);
  const [held, setHeld] = useState<number | null>(null);
  const [hover, setHover] = useState<{ on: boolean; low: boolean }>({ on: false, low: false });
  useEffect(() => {
    void window.api.getState().then(setApp);
    const size = () => setInner(window.innerWidth);
    window.addEventListener('resize', size);
    const off = [window.api.onState(setApp), window.api.float.onWidth(setHeld), window.api.float.onHover(setHover)];
    return () => { off.forEach((f) => f()); window.removeEventListener('resize', size); };
  }, []);
  if (!app) return null;

  const c = app.clock;
  const l = layout(c.theme, held ?? clockWidthOf(c.theme, inner));
  const set = (patch: Partial<ClockSettings>) => window.api.send({ type: 'clock.set', patch });
  const grab = (kind: 'move' | 'resize') => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    window.api.float.drag(kind);
  };
  const drop = () => window.api.float.drop();
  const kind = `${c.theme === 'sword' ? 'square ' : ''}${c.darkText && c.theme !== 'wing' ? 'day' : ''}`;
  return (
    <div className={`stage ${kind}`}>
      {hover.on && <div className="frame" style={{ left: l.frame.x, top: l.frame.y, width: l.frame.width, height: l.frame.height }} onPointerDown={grab('move')} onLostPointerCapture={drop} />}
      <div style={{ position: 'absolute', pointerEvents: 'none', left: l.clock.x, top: l.clock.y, opacity: c.opacity / 100 }}>
        <Clock settings={c} width={l.clock.width} mode={l.mode} now={now} />
      </div>
      {hover.on && <>
        <div className="tools" style={{ right: `calc(100% - ${l.frame.x + l.frame.width}px)`, top: hover.low ? l.frame.y + 6 : 0 }}>
          <button aria-label={c.pinned ? '取消置頂' : '永遠置頂'} title={c.pinned ? '取消置頂' : '永遠置頂'} aria-pressed={c.pinned} onClick={() => set({ pinned: !c.pinned })}><Icon name="pin" /></button>
          <button aria-label="鎖定位置" title={`鎖定，滑鼠會穿透。從${TRAY}解鎖`} onClick={() => set({ locked: true })}><Icon name="unlocked" /></button>
          <button aria-label="時鐘設定" title="時鐘設定" onClick={() => window.api.send({ type: 'settings.open', page: 'clock' })}><Icon name="sliders" /></button>
          <button aria-label="隱藏時鐘" title={`隱藏，從${TRAY}再打開`} onClick={() => set({ visible: false })}><Icon name="close" /></button>
        </div>
        <div className="corner" title="拉這裡縮放" style={{ left: l.frame.x + l.frame.width - 22, top: l.frame.y + l.frame.height - 22 }} onPointerDown={grab('resize')} onLostPointerCapture={drop} />
      </>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<FloatingClock />);
