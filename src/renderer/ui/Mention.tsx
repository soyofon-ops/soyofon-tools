import { useEffect, useRef } from 'react';
import type { Bot } from '../../shared/secretary';
import { Icon } from './Icon';
import './mention.css';
import type { Mentions } from './useMention';

const ABILITY: Record<Bot['ability'], string> = { think: '只靠想', web: '能上網查' };
const last = (folder: string) => folder.split(/[\\/]/).filter(Boolean).at(-1) ?? folder;
export const canDo = (b: Bot) => (b.folder ? `只做「${last(b.folder)}」` : ABILITY[b.ability]);

/** Who the words will go to, inside the field. */
export function Chosen({ m }: { m: Mentions }) {
  if (!m.chosen.length) return null;
  return (
    <div className="chosen" role="group" aria-label="交給">
      {m.chosen.map((b) => <span key={b.id}>{b.name}<button type="button" aria-label={`不交給${b.name}`} title={`不交給${b.name}`} onMouseDown={(e) => e.preventDefault()} onClick={() => m.flip(b.id)}><Icon name="close" size={13} /></button></span>)}
    </div>
  );
}

/** The helpers to choose from. The keyboard stays in the field, so the mouse must not take it away. */
export function Choose({ m, wide }: { m: Mentions; wide?: boolean }) {
  const now = useRef<HTMLButtonElement>(null);
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest' }); }, [m.active, m.open]);
  if (!m.open) return null;
  return (
    <div className="choose" data-area role="group" aria-label="交給哪些子機器人" onMouseDown={(e) => e.preventDefault()}>
      {m.hits.length ? (
        <div className="list">
          {m.hits.map((b, i) => (
            <button key={b.id} ref={i === m.active ? now : undefined} type="button" tabIndex={-1} aria-pressed={m.has(b.id)} data-now={i === m.active || undefined} title={b.folder ?? undefined} onMouseMove={() => { if (i !== m.active) m.point(i); }} onClick={() => m.tick(b.id)}>
              <span className="box">{m.has(b.id) && <Icon name="check" size={14} />}</span>
              <b>{b.name}</b><span className="skill">{b.skill}</span>{wide && <em>{canDo(b)}</em>}
            </button>
          ))}
        </div>
      ) : <p>{m.query ? '沒有符合的子機器人' : '現在沒有能交辦的子機器人'}</p>}
      {m.hits.length > 0 && <footer>{wide && <span>↑↓ 移動</span>}<span>空白鍵 可選多個</span><span>{m.more ? 'Enter 完成' : 'Enter 選定'}</span>{wide && <span>Esc 收起</span>}</footer>}
    </div>
  );
}
