import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Rect } from '../../shared/types';
import './select.css';

function Select() {
  const [from, setFrom] = useState<{ x: number; y: number } | null>(null);
  const [to, setTo] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') window.api.select.cancel(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  // icons are square, so the frame is too
  const box: Rect | null = from && to ? (() => {
    const side = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    return { x: to.x < from.x ? from.x - side : from.x, y: to.y < from.y ? from.y - side : from.y, width: side, height: side };
  })() : null;
  return (
    <div className="select"
      onPointerDown={(e) => { if (e.button !== 0) return window.api.select.cancel(); e.currentTarget.setPointerCapture(e.pointerId); setFrom({ x: e.clientX, y: e.clientY }); setTo({ x: e.clientX, y: e.clientY }); }}
      onPointerMove={(e) => { if (from) setTo({ x: e.clientX, y: e.clientY }); }}
      onPointerUp={() => { if (box && box.width >= 16) window.api.select.picked(box); else { setFrom(null); setTo(null); } }}>
      {!box?.width && <div className="hint">從圖示的左上角拉到右下角，框住一格會轉 GCD 的技能<span>歪一點沒關係。按 Esc 取消</span></div>}
      {box && <div className="box" style={{ left: box.x, top: box.y, width: box.width, height: box.height }} />}
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Select />);
