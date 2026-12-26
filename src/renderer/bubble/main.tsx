import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { BubbleView } from '../../main/secretary/bubble';
import { outline, stack } from '../../shared/bubble-layout';
import '../fonts';
import { Icon } from '../ui/Icon';
import { useAsk } from '../ui/useAsk';
import './bubble.css';

const { bubble: link } = window.api;

/** The own words, typed where the choices were. Only now does the window take the keyboard. */
function Own({ back, send }: { back: () => void; send: (t: string) => void }) {
  const [text, setText] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { link.type(true); field.current?.focus(); return () => link.type(false); }, []);
  return (
    <form className="own" data-area
      // after a look at another window the keyboard has to be asked for again
      onPointerDown={() => link.type(true)} onSubmit={(e) => { e.preventDefault(); send(text); }}>
      <label htmlFor="own">自己說</label>
      <input id="own" ref={field} type="text" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') back(); }} />
      <div><button type="button" onClick={back}>回選項</button><button className="go" disabled={!text.trim()}>送出</button></div>
    </form>
  );
}

function Talk() {
  const [v, setV] = useState<BubbleView | null>(null);
  const [own, setOwn] = useState(false);
  const [mine, setMine] = useState('');
  const [size, setSize] = useState({ w: 0, h: 0, below: 0 });
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const a = useAsk(v?.ask ?? null);
  useEffect(() => { void link.load().then(setV); return link.on(setV); }, []);
  useEffect(() => { setOwn(false); }, [v?.ask?.id, a.at]);
  // the answer just given stays a moment, so that one sees it was heard
  useEffect(() => { if (!mine) return; const t = setTimeout(() => setMine(''), 2600); return () => clearTimeout(t); }, [mine]);
  const b = v?.bubble;
  const asking = b?.kind === 'ask' && !!a.q;
  // measured after every change, and the see-through rest is told to let the mouse pass
  useLayoutEffect(() => {
    const [h, f] = [head.current, foot.current];
    const next = { w: h?.offsetWidth ?? 0, h: h?.offsetHeight ?? 0, below: f?.offsetHeight ?? 0 };
    setSize((s) => (s.w === next.w && s.h === next.h && s.below === next.below ? s : next));
    link.areas([...(root.current?.querySelectorAll('[data-area]') ?? [])].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
  });
  if (!v || !b || (b.kind === 'none' && !mine)) return null;

  const { top, at } = stack(v.tip, size.h, size.below, v.height);
  const pickMine = (t: string) => { setMine(t); };
  const last = a.at + 1 === a.count;
  const choose = (i: number) => { if (!a.q!.multi && last) pickMine(a.q!.options[i]!.label); a.choose(i); };
  let body: ReactNode = null;
  if (b.kind === 'think') body = <span className="dots" role="status" aria-label="正在想"><i /><i /><i /></span>;
  else if (b.kind === 'say') body = <><Name>{v.name}</Name><p>{b.text}</p>{(b.more || b.cut) && <span className="more">{b.cut ? '看全文' : '下一段'}<Icon name={b.cut ? 'right' : 'down'} size={15} /></span>}</>;
  else if (b.kind === 'works') {
    const done = b.works.filter((w) => w.state === 'done').length;
    body = <><p className="count">分頭在做了，完成 {done}／{b.works.length}</p><ul>{b.works.map((w, i) => <li key={i} data-state={w.state}><i /><b>{w.name}</b><span>{w.state === 'working' ? w.doing || '進行中' : { waiting: '排隊中', done: '完成', stopped: '已停止', failed: '沒完成' }[w.state]}</span></li>)}</ul></>;
  } else if (asking) {
    body = <>{a.count > 1 ? <span className="step"><span>第 {a.at + 1} 題，共 {a.count} 題</span><span className="bars" aria-hidden="true">{v.ask!.questions.map((_, i) => <i key={i} data-on={i < a.at ? 'done' : i === a.at ? 'now' : undefined} />)}</span></span> : <Name>{v.name}</Name>}<p>{a.q!.question}</p></>;
  }
  // a click on the words turns the page; a question has its own buttons
  const turns = (b.kind === 'say' || b.kind === 'works') && !v.locked;
  return (
    <div ref={root} className={`room ${v.style} ${v.side}`} style={{ height: v.height, opacity: Math.max(0.6, v.opacity / 100) }}>
      {body && (
        <div ref={head} className={`bubble ${b.kind}`} style={{ top, visibility: size.h ? 'visible' : 'hidden' }} data-area={turns || undefined}
          onClick={turns ? link.next : undefined} title={turns ? (b.kind === 'say' && b.more ? '看下一段' : '打開對話') : undefined} onPointerEnter={() => link.hold(true)} onPointerLeave={() => link.hold(false)}>
          {size.h > 0 && <svg className="shape" aria-hidden="true" width={size.w + 40} height={size.h + 24} viewBox={`-2 -10 ${size.w + 40} ${size.h + 24}`}><path d={outline(v.style, size.w, size.h, at)} />{v.style === 'game' && <path className="gem" d="M0 -8L5 0L0 8L-5 0Z" />}</svg>}
          <div className="words">{body}</div>
        </div>
      )}
      <div ref={foot} className="foot" style={{ top: body ? top + size.h + 12 : v.tip }}>
        {asking && (own ? <Own back={() => setOwn(false)} send={(t) => { if (last) pickMine(t.trim()); a.answer(t); }} /> : (
          <div className="choices" role="group" aria-label={a.q!.question}>
            {a.q!.options.map((o, i) => (
              <button key={i} className="choice" data-area aria-pressed={a.q!.multi ? a.picked.includes(i) : undefined} onClick={() => choose(i)}>
                {a.q!.multi && <span className="tick">{a.picked.includes(i) && <Icon name="check" size={14} />}</span>}
                <span className="label"><b>{o.label}</b>{o.description && <small>{o.description}</small>}</span>
              </button>
            ))}
            {a.q!.multi && <button className="send" data-area disabled={!a.picked.length} onClick={() => { if (last) pickMine(a.picked.map((i) => a.q!.options[i]!.label).join('、')); a.send(); }}>{a.picked.length ? `送出 ${a.picked.length} 項` : '至少選一個'}</button>}
            <div className="extra">
              {a.at > 0 && <button data-area onClick={a.back}>上一題</button>}
              <button data-area onClick={() => setOwn(true)}><Icon name="pen" size={16} />自己說</button>
            </div>
          </div>
        ))}
        {!asking && mine && <div className="mine">{mine}</div>}
      </div>
    </div>
  );
}
const Name = ({ children }: { children: string }) => <span className="name">{children}</span>;

createRoot(document.getElementById('root')!).render(<Talk />);
