import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { BubbleView } from '../../main/secretary/bubble';
import { lastLine, overflows, wholeOf } from '../../shared/secretary';
import { outline, stack } from '../../shared/bubble-layout';
import '../fonts';
import { Icon } from '../ui/Icon';
import { Choose, Chosen } from '../ui/Mention';
import { PickPictures, Shots } from '../ui/Pictures';
import { useAsk } from '../ui/useAsk';
import { useMention, type Mentions } from '../ui/useMention';
import { letGo, sentOf, usePictures, type Draft, type Pictures } from '../ui/usePictures';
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

/** What the user wants to say. Enter sends it, but not the Enter that picks a word while writing Chinese. */
function Say({ v, field, text, to, pics, picking, send }: { pics: Pictures; picking: (on: boolean) => void; v: BubbleView; field: React.RefObject<HTMLTextAreaElement | null>; text: string; to: Mentions; send: () => void }) {
  useLayoutEffect(() => { const f = field.current; if (f) { f.style.height = 'auto'; f.style.height = `${Math.min(99, f.scrollHeight)}px`; } }, [text]);
  return (
    <form className={`talk ${pics.over ? 'over' : ''}`} data-area onPointerDown={() => link.type(true)} onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="line">
        <div className="entry" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); field.current?.focus(); } }}><Shots p={pics} /><Chosen m={to} /><textarea ref={field} rows={1} value={text} maxLength={20000} aria-label={`對${v.name}說`} placeholder={to.chosen.length ? `要${to.chosen.length > 1 ? '它們' : '它'}做什麼？` : v.busy ? '可以先打，說完再送' : `對${v.name}說`} {...to.field}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (to.key(e)) return;
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } else if (e.key === 'Escape') { e.preventDefault(); link.close(); }
          }} /></div>
        {v.busy ? <button type="button" className="go halt" aria-label="停止" title="停止" onClick={() => window.api.desk.do({ type: 'stop' })}><Icon name="stop" size={18} /></button>
          : <button className="go" aria-label="送出" title="送出" disabled={pics.pending > 0 || (!text.trim() && !pics.list.length)}><Icon name="send" size={18} /></button>}
      </div>
      <div className="tips"><span>{pics.over ? '放開就加進來' : to.open ? '選好後直接打字' : v.bots.length ? '@ 選子機器人，Enter 送出' : 'Enter 送出，Esc 收起'}</span><PickPictures p={pics} size={17} picking={picking} /><button type="button" aria-label="打開對話視窗" title="打開對話視窗" onClick={() => window.api.send({ type: 'secretary.talk' })}><Icon name="chat" size={16} /></button><button type="button" aria-label="收起" title="收起" onClick={link.close}><Icon name="close" size={16} /></button></div>
    </form>
  );
}

function Talk() {
  const [v, setV] = useState<BubbleView | null>(null);
  const [own, setOwn] = useState(false);
  const [mine, setMine] = useState('');
  const [mineSeen, setMineSeen] = useState<Draft[]>([]);
  /** Who that was given to. */
  const [given, setGiven] = useState('');
  const [size, setSize] = useState({ w: 0, h: 0, below: 0 });
  const head = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const a = useAsk(v?.ask ?? null);
  /** What the question is about does not fit in its box. */
  const [long, setLong] = useState(false);
  // kept while the field is away, so nothing half written is lost
  const [draft, setDraft] = useState('');
  // for which opening the keyboard went elsewhere. An earlier one says nothing about this one
  const [left, setLeft] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const to = useMention(v?.bots ?? [], draft, setDraft, field);
  const seen = useRef(0);
  useEffect(() => { void link.load().then(setV); return link.on(setV); }, []);
  useEffect(() => { setOwn(false); }, [v?.ask?.id, a.at]);
  // the answer just given stays a moment, so that one sees it was heard
  useEffect(() => { if (!mine && !mineSeen.length) return; const t = setTimeout(() => { setMine(''); setMineSeen([]); }, 2600); return () => clearTimeout(t); }, [mine, mineSeen]);
  useEffect(() => () => letGo(mineSeen), [mineSeen]);
  const b = v?.bubble;
  const asking = b?.kind === 'ask' && !!a.q;
  /** The system's window to choose files is open. */
  const [picking, setPicking] = useState(false);
  const pics = usePictures(!!v?.input && !asking, () => { link.type(true); field.current?.focus(); });
  // the keyboard is only taken when it was asked for, not when the field comes back after a question
  useEffect(() => {
    if (!v?.input || v.focus === seen.current) return;
    seen.current = v.focus;
    if (asking) setOwn(true); else { link.type(true); field.current?.focus(); }
  }, [v?.input, v?.focus]);
  useEffect(() => {
    const [out, back] = [() => setLeft(seen.current), () => setLeft(0)];
    window.addEventListener('blur', out);
    window.addEventListener('focus', back);
    return () => { window.removeEventListener('blur', out); window.removeEventListener('focus', back); };
  }, []);
  // left alone with nothing in it and nothing to read, it goes by itself
  const idle = !!v?.input && left === v.focus && !draft.trim() && !to.chosen.length && !pics.any && !pics.note && !pics.over && !picking && b?.kind === 'none' && !v.busy;
  // not at once: while a window opens, the keyboard can go back and forth for a moment
  useEffect(() => {
    if (!idle) return;
    const t = setTimeout(() => { if (!document.hasFocus()) link.close(); }, 350);
    return () => clearTimeout(t);
  }, [idle]);
  // once it is sent the field goes away. What she answers still stands in the bubble
  const say = () => { const t = draft.trim(); if ((!t && !pics.list.length) || pics.pending || v?.busy) return; const along = pics.take(); setMine(t); setMineSeen(along); setGiven(to.chosen.map((x) => x.name).join('、')); setDraft(''); window.api.desk.do({ type: 'say', text: t, ...(along.length ? { pictures: sentOf(along) } : {}), ...(to.chosen.length ? { to: to.chosen.map((x) => x.id) } : {}) }); to.clear(); link.close(); };
  // measured after every change, and the see-through rest is told to let the mouse pass
  useLayoutEffect(() => {
    const [h, f] = [head.current, foot.current];
    const next = { w: h?.offsetWidth ?? 0, h: h?.offsetHeight ?? 0, below: f?.offsetHeight ?? 0 };
    setSize((s) => (s.w === next.w && s.h === next.h && s.below === next.below ? s : next));
    const box = root.current?.querySelector('.whole');
    setLong(!!box && box.scrollHeight > box.clientHeight + 1);
    link.areas([...(root.current?.querySelectorAll('[data-area]') ?? [])].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
  });
  if (!v || !b || (b.kind === 'none' && !mine && !mineSeen.length && !v.input && !v.news)) return null;

  const { top, at } = stack(v.tip, size.h, size.below, v.height);
  const pickMine = (t: string) => { setMine(t); setMineSeen([]); setGiven(''); };
  const last = a.at + 1 === a.count;
  const choose = (i: number) => { if (!a.q!.multi && last) pickMine(a.q!.options[i]!.label); a.choose(i); };
  let body: ReactNode = null;
  if (b.kind === 'think') body = <span className="dots" role="status" aria-label="正在想"><i /><i /><i /></span>;
  else if (b.kind === 'say') body = <><Name>{v.name}</Name><p>{b.text}</p>{b.pictures && <Seen files={b.pictures} />}{(b.more || b.cut) && <span className="more">{b.cut ? '看全文' : '下一段'}<Icon name={b.cut ? 'right' : 'down'} size={15} /></span>}</>;
  else if (b.kind === 'works') {
    const done = b.works.filter((w) => w.state === 'done').length;
    body = <><p className="count">分頭在做了，完成 {done}／{b.works.length}</p><ul>{b.works.map((w, i) => <li key={i} data-state={w.state}><i /><b>{w.name}</b><span>{w.state === 'working' ? w.doing || '進行中' : { waiting: '排隊中', done: '完成', stopped: '已停止', failed: '沒完成' }[w.state]}</span></li>)}</ul></>;
  } else if (asking) {
    const whole = wholeOf(v.ask!);
    body = <>{a.count > 1 ? <span className="step"><span>第 {a.at + 1} 題，共 {a.count} 題</span><span className="bars" aria-hidden="true">{v.ask!.questions.map((_, i) => <i key={i} data-on={i < a.at ? 'done' : i === a.at ? 'now' : undefined} />)}</span></span> : <Name>{v.name}</Name>}{whole ? <><p>{whole.head}</p><Whole key={v.ask!.id} rows={whole.rows} />{long && <p className="note">內容比較長，往下捲看完再決定</p>}<p className="end">{lastLine(a.q!.question)}</p></> : <p>{a.q!.question}</p>}{a.q!.code !== undefined && <pre data-area tabIndex={0}>{a.q!.code}</pre>}{a.q!.code !== undefined && overflows(a.q!.code, 4, 30) && <p className="note">內容比較長，往下捲看完再決定</p>}{a.q!.note && <p className="note">{a.q!.note}</p>}</>;
  }
  else if (v.news) {
    const n = v.news;
    body = n.remind ? <>
      <div className="from"><span className="name">{v.name}</span><span><Icon name="bell" size={14} />{n.from}</span></div>
      <p className="due">{n.text}</p>
      <div className="acts"><button className="go" data-area onClick={() => window.api.desk.do({ type: 'remind.seen', id: n.id })}>知道了</button><button data-area onClick={() => window.api.desk.do({ type: 'remind.later', id: n.id })}>5 分鐘後再說</button>{n.more > 0 && <small>還有 {n.more} 個</small>}</div>
    </> : <>
      <div className="from"><span className="name">{v.name}</span><span><Icon name="clock" size={14} />{n.from}</span></div>
      <p>{n.text}</p>
      <div className="acts"><button className="go" data-area onClick={() => window.api.desk.do({ type: 'run.open', id: n.id })}>{n.good ? '看完整報告' : '看是怎麼了'}</button><button data-area onClick={() => window.api.desk.do({ type: 'run.seen', id: n.id })}>知道了</button>{n.more > 0 && <small>還有 {n.more} 份</small>}</div>
    </>;
  }
  else if (v.input) body = <><Name>{v.name}</Name><p>{v.greet}</p></>;
  // a click on the words turns the page; a question has its own buttons
  const turns = (b.kind === 'say' || b.kind === 'works') && !v.locked;
  return (
    <div ref={root} className={`room ${v.style} ${v.side}`} style={{ height: v.height, opacity: Math.max(0.6, v.opacity / 100) }}>
      {body && (
        <div ref={head} className={`bubble ${v.news ? 'news' : b.kind}`} style={{ top, visibility: size.h ? 'visible' : 'hidden' }} data-area={turns || undefined}
          onClick={turns ? link.next : undefined} title={turns ? (b.kind === 'say' && b.more ? '看下一段' : '打開對話') : undefined} onPointerEnter={() => link.hold(true)} onPointerLeave={() => link.hold(false)}>
          {size.h > 0 && <svg className="shape" aria-hidden="true" width={size.w + 40} height={size.h + 24} viewBox={`-2 -10 ${size.w + 40} ${size.h + 24}`}><path d={outline(v.style, size.w, size.h, at)} />{v.style === 'game' && <path className="gem" d="M0 -8L5 0L0 8L-5 0Z" />}</svg>}
          <div className="words">{body}</div>
          <LetGo />
        </div>
      )}
      <div ref={foot} className="foot" style={{ top: body ? top + size.h + 12 : v.tip }}>
        {asking && (own ? <Own back={() => setOwn(false)} send={(t) => { if (last) pickMine(t.trim()); a.answer(t); link.close(); }} /> : (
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
        {!asking && mineSeen.length > 0 && <div className="seen">{mineSeen.map((p) => <img key={p.id} src={p.url} alt="" />)}</div>}
        {!asking && mine && <div className="mine">{given && <small><Icon name="bots" size={14} />交給 {given}</small>}<span>{mine}</span></div>}
        {!asking && v.input && <Say v={v} field={field} text={draft} to={to} pics={pics} picking={setPicking} send={say} />}
        {!asking && v.input && <Choose m={to} />}
      </div>
    </div>
  );
}
/** A bubble that goes away under the pointer never sees it leave. */
const LetGo = () => { useEffect(() => () => link.hold(false), []); return null; };
const FEW = 3;
/** The pictures she shows, small. A click on the bubble opens the talk, where they are whole. */
const Seen = ({ files }: { files: string[] }) => <span className={`shows ${files.length === 1 ? 'one' : ''}`} role="img" aria-label={`${files.length} 張圖`}>{files.slice(0, FEW).map((f, i) => <span key={f}><img src={`figure://said/${f}`} alt="" draggable={false} />{i === FEW - 1 && files.length > FEW && <b>+{files.length - FEW}</b>}</span>)}</span>;
/** What a yes would mean, word for word. */
const Whole = ({ rows }: { rows: { label: string; text: string; was?: string }[] }) => <dl className="whole" data-area tabIndex={0}>{rows.map((r) => <div key={r.label}><dt>{r.label}</dt><dd>{r.text}</dd>{r.was !== undefined && <dd className="was">原本：{r.was}</dd>}</div>)}</dl>;
const Name = ({ children }: { children: string }) => <span className="name">{children}</span>;

createRoot(document.getElementById('root')!).render(<Talk />);
