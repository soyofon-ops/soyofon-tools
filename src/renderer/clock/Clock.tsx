import { useEffect, useId, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Mode } from '../../shared/clock-layout';
import { clockHeight, smallText } from '../../shared/clock-layout';
import { gameMinutes, hhmm } from '../../shared/game-time';
import type { ClockSettings } from '../../shared/types';
import { PATHS } from './paths';
import blade0 from './art/blade0.webp';
import blade1 from './art/blade1.webp';
import plate from './art/plate.webp';
import star from './art/star.webp';
import trail0 from './art/trail0.webp';
import trail1 from './art/trail1.webp';
import wing from './art/wing.webp';
import './clock.css';

const MINUTE = 60000;

/** Moves its element along one path a minute. The animation runs on the graphics card; every second it is checked against the clock. */
function useGlide<T extends Element>(path: string, now: Date) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const t = Date.now() % MINUTE;
    let a = el.getAnimations().find((x) => x.id === path);
    if (!a) {
      a = el.animate(PATHS[path]!.map(([offset, transform, opacity]) => ({ offset, transform, opacity })), { id: path, duration: MINUTE, iterations: Infinity });
      a.currentTime = t;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { a.pause(); a.currentTime = t; return; }
    if (a.playState === 'paused') a.play();
    const off = (((Number(a.currentTime) - t) % MINUTE) + 1.5 * MINUTE) % MINUTE - MINUTE / 2;
    if (Math.abs(off) > 60) a.currentTime = t;
  }, [now, path]);
  return ref;
}

const full: CSSProperties = { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' };

function Star({ path, size, now }: { path: string; size: [number, number]; now: Date }) {
  const ref = useGlide<HTMLDivElement>(path, now);
  return <div ref={ref} className="glide" style={full}><img src={star} alt="" style={{ left: 0, top: 0, width: `${size[0]}%`, height: `${size[1]}%`, margin: `${-size[0] / 2}% 0 0 ${-size[0] / 2}%` }} /></div>;
}

function LightTrail({ now }: { now: Date }) {
  const ref = useGlide<HTMLDivElement>('trail', now);
  return (
    <div ref={ref} className="glide" style={{ ...full, height: '80%', transformOrigin: '100% 50%' }}>
      <img src={trail0} alt="" className="shimmer" style={full} />
      <img src={trail1} alt="" className="shimmer late" style={full} />
    </div>
  );
}

const blade: CSSProperties = { left: '-7.78%', top: 0, width: '110%', height: '100%' };

function Sword({ now }: { now: Date }) {
  const cut = useGlide<HTMLDivElement>('cut', now);
  const lit = useGlide<HTMLImageElement>('lit', now);
  return (
    <div style={{ ...full, transformOrigin: '50% 69%', transform: 'rotate(-2deg)' }}>
      <img src={blade0} alt="" style={blade} />
      <div ref={cut} className="glide" style={{ position: 'absolute', overflow: 'hidden', ...blade }}><img ref={lit} src={blade1} alt="" className="glide" style={full} /></div>
      <img src={plate} alt="" style={blade} />
      <Star path="starC" size={[18.89, 51.52]} now={now} />
    </div>
  );
}

/** Text that brightens briefly when it changes. */
const Turn = ({ children, slow, ...p }: { children: string; slow?: boolean } & React.SVGProps<SVGTextElement>) => <text key={children} className={slow ? 'turn slow' : 'turn'} {...p}>{children}</text>;

const Hours = ({ hm, x, y, colon }: { hm: string; x: [number, number, number, number]; y: number; colon: ReactNode }) => (
  <>{[0, 1, 3, 4].map((i, n) => <Turn key={n + hm[i]!} slow x={x[n]} y={y}>{hm[i]!}</Turn>)}{colon}</>
);

const WEEK = '日一二三四五六';

export function Clock({ settings: s, width, mode, now, label = '時鐘' }: { settings: ClockSettings; width: number; mode: Mode; now: Date; label?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const height = clockHeight(s.theme, width, mode);
  const two = (n: number) => String(n).padStart(2, '0');
  const hm = `${two(now.getHours())}:${two(now.getMinutes())}`;
  const sec = two(now.getSeconds());
  const day = WEEK[now.getDay()]!;
  const long = `${now.getMonth() + 1}月${now.getDate()}日　星期${day}`;
  const short = `${now.getMonth() + 1}/${now.getDate()} 週${day}`;
  const game = `${s.game.name} ${hhmm(gameMinutes(now.getTime(), s.game))}`.trim();
  const dark = s.darkText && s.theme !== 'wing';
  const shade = dark ? undefined : `url(#${id}s)`;
  const ink = dark ? '#06303c' : `url(#${id}g)`;
  const inkSmall = dark ? '#0b4552' : '#e4fff6';
  const inkAccent = dark ? '#08766b' : '#ecff9a';
  const row = s.date || s.gameTime;
  const both = s.date && s.gameTime;
  /** The date with the game's time after it, in one line. `fs` is the size of its letters, and `room` what it may take up. */
  const line = (fs: number, room: number) => {
    const date = s.date && ((both ? 13.4 : 8.4) * fs <= room ? long : short);
    return <>{date && <tspan fill={inkSmall}>{date}</tspan>}{s.gameTime && <tspan fill={inkAccent} dx={date ? '0.8em' : undefined}>{game}</tspan>}</>;
  };
  const seconds = s.seconds && mode !== 'min';
  const said = `${label}，${hm}${s.date ? `，${long}` : ''}${s.gameTime ? `，${game}` : ''}`;
  const box: CSSProperties = { position: 'relative', width, height };
  const defs = (
    <defs>
      <filter id={`${id}s`} x="-20%" y="-30%" width="140%" height="160%"><feDropShadow dx="0" dy="0" stdDeviation="7" floodColor="#021018" floodOpacity="0.75" /></filter>
      <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1"><stop offset="0.2" stopColor="#ffffff" /><stop offset="1" stopColor="#c4fff0" /></linearGradient>
    </defs>
  );
  const svg = (viewBox: string, children: ReactNode, tall = height) => <svg role="img" aria-label={said} width={width} height={tall} viewBox={viewBox}>{defs}{children}</svg>;

  if (s.theme === 'light') {
    if (mode === 'min' && !row) return (
      <div className="clock" style={box}>
        <img src={trail0} alt="" style={{ left: '4%', top: '58%', width: '88%', height: '50%' }} />
        <img src={star} alt="" style={{ left: '80.5%', top: '58%', width: '24%', height: '59%', marginTop: '-2.5%' }} />
        {svg('0 0 520 210', <g transform="translate(18 0) skewX(-7)" fontFamily="Forum, serif" fontSize="178" textAnchor="middle" fill={dark ? ink : '#f4fffb'}>
          <Hours hm={hm} x={[118, 208, 334, 424]} y={150} colon={<text x="271" y="140" fontSize="134">:</text>} /></g>)}
      </div>
    );
    const fs = smallText(22, 800, width);
    const small = { y: 32 + (fs - 22) * 0.12, fontFamily: "'Noto Serif TC', serif", fontWeight: 600, fontSize: fs, filter: shade };
    // the light comes from the left and is there most of the minute, so the words stand a little right of the middle to weigh against it
    const dx = seconds ? 64 : 92;
    // as wide as the digits while it fits, else in one line over them
    const spread = both && 14 * fs <= 372;
    return (
      <div className="clock" style={{ ...box, height: clockHeight('light', width, 'full') }}>
        <LightTrail now={now} />
        <Star path="starA" size={[28.75, 76.67]} now={now} />
        {svg('0 0 800 300', <>
          <g transform={`translate(${23 + dx} 0) skewX(-7)`} fontFamily="Forum, serif" fontSize="178" textAnchor="middle" fill={ink} filter={shade}>
            <Hours hm={hm} x={[208, 298, 424, 514]} y={186} colon={<text x="361" y="176" fontSize="134">:</text>} /></g>
          {seconds && <Turn x={576 + dx} y={186} fontFamily="Forum, serif" fontSize={58} fill={inkAccent} filter={shade}>{sec}</Turn>}
          {spread ? <><text x={200 + dx} fill={inkSmall} {...small}>{long}</text><text x={572 + dx} textAnchor="end" fill={inkAccent} {...small}>{game}</text></>
            : row && <text x={385 + dx} textAnchor="middle" {...small}>{line(fs, 400)}</text>}
        </>, clockHeight('light', width, 'full'))}
      </div>
    );
  }

  if (s.theme === 'wing') {
    const wings = <img src={wing} alt="" style={{ left: '-4.55%', top: 0, width: '104.55%', height: '100%' }} />;
    if (mode === 'min' && !row) return (
      <div className="clock" style={box}>{wings}
        {svg('0 0 880 350', <g transform="translate(25 0) skewX(-7)" fontFamily="Federo, serif" fontSize="190" textAnchor="middle" fill="#f4fffb">
          <Hours hm={hm} x={[300, 400, 530, 630]} y={206} colon={<path d="M465 112a9 9 0 1 0 0.1 0zM465 172a9 9 0 1 0 0.1 0z" />} /></g>)}
      </div>
    );
    const fs = smallText(25, 880, width);
    const small = { y: 290 + (fs - 25) * 0.4, fontFamily: "'Noto Serif TC', serif", fontWeight: 600, fontSize: fs, filter: shade };
    return (
      <div className="clock" style={box}>{wings}
        <Star path="starB" size={[12.5, 31.43]} now={now} />
        {svg('0 0 880 350', <>
          <g transform="translate(23 0) skewX(-7)" fontFamily="Federo, serif" fontSize="146" textAnchor="middle" fill={ink} filter={shade}>
            <Hours hm={hm} x={[318, 398, 508, 590]} y={186} colon={<path d="M453 116a7 7 0 1 0 0.1 0zM453 160a7 7 0 1 0 0.1 0z" />} /></g>
          {seconds && <Turn x={668} y={150} textAnchor="middle" fontFamily="Federo, serif" fontSize={50} fill={inkAccent} filter={shade}>{sec}</Turn>}
          {row && <text x={420} textAnchor="middle" {...small}>{line(fs, 300)}</text>}
        </>)}
      </div>
    );
  }

  const face = { fontFamily: "Oxanium, 'Noto Sans TC', sans-serif", fontWeight: 600 };
  if (mode === 'min' && !row) return (
    <div className="clock" style={box}>
      <img src={blade1} alt="" style={blade} /><img src={plate} alt="" style={blade} />
      {svg('0 0 900 330', <g transform="translate(20 0) skewX(-7)" fontSize="172" textAnchor="middle" fill={dark ? '#06303c' : '#dcfff3'} {...face}>
        <Hours hm={hm} x={[318, 430, 586, 698]} y={166} colon={<path d="M502 66h12v13h-12zM502 130h12v13h-12z" />} /></g>)}
    </div>
  );
  const fs = smallText(25, 900, width);
  const fits = 10.4 * fs <= 450;
  return (
    <div className="clock" style={box}>
      <Sword now={now} />
      {svg('0 0 900 330', <>
        <g transform="translate(19 0) skewX(-7)" fontSize="138" textAnchor="middle" fill={dark ? '#06303c' : '#eafff8'} filter={shade} {...face}>
          <Hours hm={hm} x={[322, 412, 542, 632]} y={158} colon={<path d="M471 78h12v13h-12zM471 129h12v13h-12z" />} /></g>
        {seconds && <Turn x={712} y={158} textAnchor="middle" fontSize={50} fill={inkAccent} filter={shade} {...face}>{sec}</Turn>}
        {row && <text x={fits ? 288 : 477} textAnchor={fits ? 'start' : 'middle'} y={40 - (fs - 25) * 0.04} fontSize={fs} filter={shade} {...face}>{line(fs, 330)}</text>}
      </>)}
    </div>
  );
}
