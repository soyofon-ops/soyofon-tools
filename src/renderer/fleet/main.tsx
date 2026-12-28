import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { FleetView } from '../../main/secretary/fleet';
import { pose, type Ufo } from '../../shared/fleet';
import './fleet.css';

const INK = '#04222c';
const CORAL = '#ff9f8a';
/** The saucer, and the lower half of the eyes. */
const COLOURS = [['#3df0cb', '#12a58f'], ['#e2ff8c', '#7ea300'], ['#8fc8ff', '#2f7fd6'], ['#ffb0d6', '#d64f93']] as const;
const RIM = 'M5.500 36.500C12 43 52 43 58.500 36.500';

function Eye({ x, colour }: { x: number; colour: string }) {
  return <><rect x={x} y="13.500" width="5" height="11" rx="2.200" fill={INK} /><path d={`M${x} 19h5v3.300a2.200 2.200 0 0 1-2.200 2.200h-.600a2.200 2.200 0 0 1-2.200-2.200z`} fill={colour} /></>;
}

function Saucer({ u }: { u: Ufo }) {
  const [body, eye] = COLOURS[u.hue] ?? COLOURS[0];
  const bad = u.state === 'failed';
  const light = bad ? CORAL : '#ffffff';
  return (
    <svg viewBox="0 0 64 50" fill="none" strokeLinecap="round" aria-hidden="true">
      <path d="M32 6V0" stroke={INK} strokeWidth="2.400" />
      <circle cx="32" cy="-1" r="3" fill={bad ? CORAL : '#e2ff8c'} stroke={INK} strokeWidth="1.600" />
      <path d="M13 29C13 13 21 5 32 5S51 13 51 29Z" fill="#c9f7ff" fillOpacity="0.72" stroke={INK} strokeWidth="2" />
      <rect x="20" y="10" width="24" height="19" rx="7" fill="#f4fffc" stroke={INK} strokeWidth="1.800" />
      {bad ? <path d="M24.500 15.500l5 5.500M29.500 15.500l-5 5.500M34.500 15.500l5 5.500M39.500 15.500l-5 5.500" stroke={INK} strokeWidth="2" />
        : u.state === 'done' ? <path d="M24 20.500C25 16 29 16 30 20.500M34 20.500C35 16 39 16 40 20.500" stroke={INK} strokeWidth="2" />
          : <g className="blink"><Eye x={24.6} colour={eye} /><Eye x={34.4} colour={eye} /></g>}
      <path d="M16.500 19C17.500 14 20 10.500 24 8.500" stroke="#ffffff" strokeWidth="2" />
      <path d="M18 40C22 47 42 47 46 40Z" fill="#0f4552" stroke={INK} strokeWidth="2" />
      <ellipse cx="32" cy="35" rx="30" ry="8.500" fill={body} stroke={INK} strokeWidth="2" />
      <path d="M8 33C14 29 24 28.600 32 28.600" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="2" />
      <path d={RIM} stroke={INK} strokeWidth="5.500" />
      <path d={RIM} stroke={light} strokeOpacity="0.35" strokeWidth="3" />
      <path className="run" d={RIM} pathLength="100" stroke={light} strokeWidth="3" />
      {u.state === 'done' && <path d="M56 6V14M52 10H60M6 12V18M3 15H9" stroke="#e2ff8c" strokeWidth="2.400" />}
    </svg>
  );
}

function Fleet() {
  const [v, setV] = useState<FleetView | null>(null);
  const now = useRef(v);
  now.current = v;
  const els = useRef(new Map<string, HTMLDivElement>());
  useEffect(() => { void window.api.fleet.load().then((first) => setV((later) => later ?? first)); return window.api.fleet.on(setV); }, []);
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const known = new Map<string, { at: number; gone: number | null; phase: number; seed: number }>();
    let round: FleetView['round'] | null = null;
    let last = 0;
    let seed = 0;
    let frame = 0;
    const draw = (ms: number) => {
      frame = requestAnimationFrame(draw);
      const view = now.current;
      // sixty times a second is plenty, also on faster screens
      if (!view || ms - last < 14) return;
      const calm = still.matches;
      const t = ms / 1000;
      const k = calm ? 1 : 1 - Math.exp(-Math.min(0.1, (ms - last) / 1000) * 5);
      last = ms;
      // she takes them along at once; around her they glide to a new place
      const to = view.round;
      const r = round = round ? { x: round.x + (to.x - round.x) * k, y: round.y + (to.y - round.y) * k, rx: round.rx + (to.rx - round.rx) * k, ry: round.ry + (to.ry - round.ry) * k } : { ...to };
      for (const id of known.keys()) if (!view.ufos.some((u) => u.id === id)) known.delete(id);
      view.ufos.forEach((u, i) => {
        const el = els.current.get(u.id);
        if (!el) return;
        const want = (i / view.ufos.length) * Math.PI * 2;
        let f = known.get(u.id);
        if (!f) known.set(u.id, f = { at: t, gone: null, phase: want, seed: seed++ });
        f.phase += (want - f.phase) * k * 0.6;
        if (u.state !== 'working') f.gone ??= t;
        const p = pose(t, { age: t - f.at, gone: f.gone === null ? null : t - f.gone, phase: f.phase, seed: f.seed, state: u.state }, { size: view.size, rx: r.rx, ry: r.ry, away: view.away }, calm);
        el.style.transform = `translate(${(view.base.x + r.x + p.x - view.size / 2).toFixed(1)}px, ${(view.base.y + r.y + p.y - view.size * 0.39).toFixed(1)}px) rotate(${p.turn.toFixed(1)}deg) scale(${p.scale.toFixed(3)})`;
        el.style.opacity = p.show.toFixed(2);
        el.style.zIndex = p.near ? '2' : '1';
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!v) return null;
  return <div style={{ opacity: v.opacity / 100 }}>{v.ufos.map((u) => <div key={u.id} className="ufo" style={{ width: v.size, height: v.size * 0.78 }} ref={(el) => { if (el) els.current.set(u.id, el); else els.current.delete(u.id); }}><Saucer u={u} /></div>)}</div>;
}

createRoot(document.getElementById('root')!).render(<Fleet />);
