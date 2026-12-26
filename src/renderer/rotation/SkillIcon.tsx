import { createContext, useContext, useEffect, useState } from 'react';
import type { SkillSet } from '../../shared/rotation/types';
import './skill.css';

export const Skills = createContext<{ skills: SkillSet; pictures: Record<string, string> }>({ skills: {}, pictures: {} });

const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The player's own picture, or a plain block with one character. The name is in the tooltip of whatever holds it. */
export function SkillIcon({ id }: { id: string }) {
  const { skills, pictures } = useContext(Skills);
  const s = skills[id];
  if (pictures[id]) return <img className="skill" src={pictures[id]} alt="" draggable={false} />;
  const hue = (Math.max(0, Object.keys(skills).indexOf(id)) * 47 + (hash(id) % 20) + 160) % 360;
  return <span className="skill block" aria-hidden="true" style={{ background: `hsl(${hue} 42% 33%)`, borderColor: `hsl(${hue} 55% 62%)` }}><svg viewBox="0 0 40 40"><text x="20" y="21" textAnchor="middle" dominantBaseline="central">{s?.mark ?? '？'}</text></svg></span>;
}

/** One tooltip for everything that carries data-tip. Quicker than the built-in one, and it can hold two lines. */
export function Tooltip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    let timer = 0;
    let over: Element | null = null;
    const find = (e: Event) => (e.target instanceof Element ? e.target.closest('[data-tip]') : null);
    const show = (e: Event) => {
      const el = find(e);
      if (el === over) return;
      over = el;
      clearTimeout(timer);
      setTip(null);
      if (el) timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect();
        const below = r.top < 90;
        setTip({ text: el.getAttribute('data-tip')!, x: Math.min(window.innerWidth - 130, Math.max(130, r.left + Math.min(r.width, 200) / 2)), y: below ? r.bottom + 8 : r.top - 8, below });
      }, 200);
    };
    const hide = () => { over = null; clearTimeout(timer); setTip(null); };
    document.addEventListener('pointerover', show);
    document.addEventListener('focusin', show);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('scroll', hide, true);
    return () => { clearTimeout(timer); document.removeEventListener('pointerover', show); document.removeEventListener('focusin', show); document.removeEventListener('focusout', hide); document.removeEventListener('pointerdown', hide); document.removeEventListener('scroll', hide, true); };
  }, []);
  return tip && <div className={tip.below ? 'tip below' : 'tip'} role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>;
}
