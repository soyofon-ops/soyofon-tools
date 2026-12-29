import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { FleetView } from '../../main/secretary/fleet';
import { pose, type Ufo } from '../../shared/fleet';
import './fleet.css';

/** All taken from the figure she usually wears: her outline, her hairband, the gold on her clothes, her stars. */
const INK = '#3a2430';
const BAND = '#3b2d3c';
/** The saucer from above, and its shade. */
const COLOURS = [['#55b3ac', '#358882'], ['#a3a5dc', '#6a70b4'], ['#f6d07c', '#d79c48'], ['#f4f1f6', '#c3bccf']] as const;
const RIM = 'M5.500 36.500C12 43 52 43 58.500 36.500';

/** Two colours like hers, with a bit of light in the middle. */
function Eye({ x }: { x: number }) {
  return <><rect x={x} y="16.300" width="4.400" height="10" rx="2.100" fill="#4b56ad" /><path d={`M${x} 21.300h4.400v2.900a2.100 2.100 0 0 1-2.100 2.100h-.200a2.100 2.100 0 0 1-2.100-2.100z`} fill="#f08cf0" /><rect x={x + 1.3} y="19.200" width="1.800" height="3.600" rx="0.900" fill="#a9ecff" /></>;
}

function Star({ x, y, r, ...look }: { x: number; y: number; r: number; fill: string; stroke: string; strokeWidth: number }) {
  const n = r * 0.14;
  return <path d={`M${x} ${y - r}Q${x + n} ${y - n} ${x + r} ${y}Q${x + n} ${y + n} ${x} ${y + r}Q${x - n} ${y + n} ${x - r} ${y}Q${x - n} ${y - n} ${x} ${y - r}Z`} {...look} />;
}

function Saucer({ u }: { u: Ufo }) {
  const [top, shade] = COLOURS[u.hue] ?? COLOURS[0];
  const bad = u.state === 'failed';
  const spark = { fill: '#ffe65c', stroke: '#c79a2a', strokeWidth: 0.8 };
  return (
    <svg viewBox="0 0 64 50" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M32 6V1" stroke={INK} strokeWidth="1.800" />
      <Star x={32} y={-1.8} r={5.4} fill={bad ? '#e0705f' : '#ffe65c'} stroke={INK} strokeWidth={1.2} />
      <path d="M13 30C13 13 21 4.500 32 4.500S51 13 51 30Z" fill="#dff6ee" fillOpacity="0.78" stroke={INK} strokeWidth="1.600" />
      <rect x="18.500" y="8" width="27" height="23" rx="9" fill="#e1dfe1" stroke={INK} strokeWidth="1.300" />
      <path d="M39 8.600C43 9 45 12 45 17V26C45 28 44 30 42 30.500C43 24 43 15 39 8.600Z" fill="#b9aeaf" />
      <path d="M19 15.500C19.300 13 20 11.500 21.500 10.200C28 7.600 36 7.600 42.500 10.200C44 11.500 44.700 13 45 15.500C37 12.400 27 12.400 19 15.500Z" fill={BAND} />
      <path d="M27.500 8.800L30 11L28.200 13L25.600 11.200Z" fill="#62cbb9" />
      <rect x="21.500" y="14.800" width="21" height="14" rx="5.500" fill="#fff6f1" />
      <ellipse cx="24.300" cy="26.800" rx="2" ry="1.100" fill="#f7bfb4" />
      <ellipse cx="39.700" cy="26.800" rx="2" ry="1.100" fill="#f7bfb4" />
      {bad ? <path d="M25 17.500l5 5.500M30 17.500l-5 5.500M34 17.500l5 5.500M39 17.500l-5 5.500" stroke="#7a3a48" strokeWidth="2" />
        : u.state === 'done' ? <path d="M24.500 22.500C25.500 18 29.500 18 30.500 22.500M33.500 22.500C34.500 18 38.500 18 39.500 22.500" stroke="#4b56ad" strokeWidth="2.200" />
          : <g className="blink"><Eye x={25.4} /><Eye x={34.2} /></g>}
      <path d="M16.500 20C17.300 14.500 19.500 11 23 8.500" stroke="#ffffff" strokeWidth="1.800" />
      <path d="M18 40C22 47.500 42 47.500 46 40Z" fill={BAND} stroke={INK} strokeWidth="1.600" />
      <ellipse cx="32" cy="35" rx="30" ry="8.500" fill={top} stroke={INK} strokeWidth="1.600" />
      <path d="M2.800 35.500C12 40 52 40 61.200 35.500C59 45 5 45 2.800 35.500Z" fill={shade} />
      <path d="M8 33C12 30 17 29 22 28.500" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1.700" />
      <path d={RIM} stroke={INK} strokeWidth="5.600" />
      <path d={RIM} stroke="#d2ab74" strokeWidth="4.200" />
      <path d={RIM} stroke={BAND} strokeWidth="2.900" />
      <path className="run" d={RIM} pathLength="100" stroke={bad ? '#ff7d68' : '#c9f7e6'} strokeWidth="2.600" />
      <g stroke={INK}>
        <path d="M32 33.500C28.500 29.800 24.800 30.400 23.800 33.400C25.500 37 30 37 32 33.500ZM32 33.500C35.500 29.800 39.200 30.400 40.200 33.400C38.500 37 34 37 32 33.500Z" fill="#f59a2c" />
        <circle cx="32" cy="33.500" r="2.100" fill="#f3eee9" />
      </g>
      {u.state === 'done' && <><Star x={58} y={9} r={5.5} {...spark} /><Star x={5} y={13} r={4} {...spark} /></>}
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
