import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Ask, BotCard, Chat, Desk, Message, Work } from '../../shared/secretary';
import { ABILITY, foldersOf, lastLine, overflows, ready, TRAITS, traitText, wordsOf } from '../../shared/secretary';
import { fullTime, nearDay, timeOf, type Card, type RunLine } from '../../shared/schedule';
import { comingOf, left, type Reminder } from '../../shared/remind';
import { siteOf, type Picture, type Shown as ShownPicture } from '../../shared/pictures';
import type { AppState, SettingsPage } from '../../shared/types';
import '../fonts';
import { Icon } from '../ui/Icon';
import '../ui/ui.css';
import { canDo, Choose, Chosen } from '../ui/Mention';
import { DropHere, PickPictures, Shots } from '../ui/Pictures';
import { useAsk } from '../ui/useAsk';
import { useMention } from '../ui/useMention';
import { letGo, sentOf, usePictures } from '../ui/usePictures';
import './chat.css';
import { History } from './History';
import { Reminders } from './Reminders';
import { Talks } from './Talks';
import { Text } from './Text';
import type { TalkLine } from '../../shared/talks';

const act = window.api.desk.do;
const settings = (page: SettingsPage) => window.api.send({ type: 'settings.open', page });
const STATE: Record<Work['state'], string> = { waiting: '排隊中', working: '進行中', done: '完成', stopped: '已停止', failed: '沒完成' };

function Report({ w }: { w: Work }) {
  const [open, setOpen] = useState(false);
  const live = w.state === 'working' || w.state === 'waiting';
  return (
    <li className="work" data-state={w.state}>
      <button className="workhead" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="lamp" aria-hidden="true" />
        <b>{w.name}</b>
        <span className="what">{live && w.doing ? w.doing : w.task.replace(/\s+/g, ' ')}</span>
        <span className="state">{STATE[w.state]}</span>
        <span className="turn"><Icon name="down" size={16} /></span>
      </button>
      {w.state === 'working' && <button className="halt" title={`停止${w.name}`} aria-label={`停止${w.name}`} onClick={() => act({ type: 'stop.work', id: w.id })}><Icon name="stop" size={16} /></button>}
      {open && <div className="detail"><h4>交代的工作</h4><p>{w.task}</p>{w.folder && <><h4>工作目錄</h4><p>{w.folder}</p></>}{w.changed.length > 0 && <><h4>改了 {w.changed.length} 個檔案</h4><ul className="files">{w.changed.map((f) => <li key={f}>{f}</li>)}</ul></>}{w.report && <><h4>報告</h4><Text>{w.report}</Text></>}</div>}
    </li>
  );
}

type Asking = ReturnType<typeof useAsk>;

/** A plan she wants to make, as it would be. */
const PlanCard = ({ c }: { c: Card }) => (
  <section className="plancard" aria-label="要排的工作">
    <header><time>{c.time}</time><span><b>{c.bot}</b><small>{c.when}</small></span></header>
    <p>{c.task}</p>
    <footer>第一次：{c.first}</footer>
  </section>
);
/** A helper as she would add it, or what she would change about one. */
const BotPlan = ({ c }: { c: BotCard }) => (
  <section className="plancard botcard" aria-label={c.was ? '要修改的子機器人' : '要新增的子機器人'}>
    <header><Icon name="bots" size={26} /><span><b>{c.was?.name ?? c.name}</b><small>{c.was ? '修改' : c.folder ? '只做工作目錄裡的事' : ABILITY[c.ability]}</small></span></header>
    {c.was ? <dl>{TRAITS.filter((t) => c.was![t.id] !== undefined).map((t) => <Fragment key={t.id}><dt>{t.label}</dt><dd><span className="was"><i>原本</i>{traitText(c.was!, t.id)}</span><span className="now"><i>改成</i>{traitText(c, t.id)}</span></dd></Fragment>)}</dl>
      : <dl><dt>專長</dt><dd>{c.skill}</dd>{c.style && <><dt>做事方式</dt><dd>{c.style}</dd></>}{c.folder && <><dt>工作目錄</dt><dd>新增時由你選，一開始只看不改</dd></>}</dl>}
  </section>
);

/** What a helper wants to do, word for word. */
const Step = ({ code, note }: { code?: string; note?: string }) => (code !== undefined ? <><pre className="step-code" tabIndex={0}>{code}</pre>{overflows(code, 8, 60) && <p className="step-note">內容比較長，往下捲看完整內容</p>}{note && <p className="step-note">{note}</p>}</> : null);

/** A question that still waits. Its choices stand on the user's side, because one of them will be the user's words. */
function Choices({ a, ask: { plan, bot } }: { a: Asking; ask: Ask }) {
  const q = a.q!;
  return (
    <>
      {plan && <PlanCard c={plan} />}{bot && <BotPlan c={bot} />}
      <div className="says">{a.count > 1 && <span className="step">第 {a.at + 1} 題，共 {a.count} 題</span>}<Text>{plan || bot ? lastLine(q.question) : q.question}</Text><Step code={q.code} note={q.note} /></div>
      <div className="choices" role="group" aria-label={q.question}>
        {q.options.map((o, i) => (
          <button key={i} className="choice" aria-pressed={q.multi ? a.picked.includes(i) : undefined} onClick={() => a.choose(i)}>
            {q.multi && <span className="tick">{a.picked.includes(i) && <Icon name="check" size={14} />}</span>}
            <span><b>{o.label}</b>{o.description && <small>{o.description}</small>}</span>
          </button>
        ))}
        {q.multi && <button className="sendall" disabled={!a.picked.length} onClick={a.send}>{a.picked.length ? `送出 ${a.picked.length} 項` : '至少選一個'}</button>}
        <p className="aside">{a.at > 0 && <button className="link" onClick={a.back}>上一題</button>}都不合適就直接在下面打字</p>
      </div>
    </>
  );
}

/** A single picture in its own shape, several as a row of squares. */
function Seen({ all, zoom }: { all: Picture[]; zoom: (p: Picture) => void }) {
  const one = all.length === 1;
  return (
    <div className="seen">
      {all.map((p, i) => {
        const k = Math.min(1, 280 / p.width, 220 / p.height);
        return <button key={p.file} title="放大" aria-label={`放大第 ${i + 1} 張圖`} onClick={() => zoom(p)} style={one ? { width: Math.max(48, Math.round(p.width * k)), height: Math.max(48, Math.round(p.height * k)) } : undefined}><img src={`figure://said/${p.file}`} alt="" draggable={false} /></button>;
      })}
    </div>
  );
}

const From = ({ p }: { p: ShownPicture }) => (p.web ? <button className="link" title={p.web} onClick={() => act({ type: 'web', url: p.web! })}>{siteOf(p.web)}</button> : p.path ? <span className="file"><Icon name="folder" size={15} />{p.path}</span> : null);

/** Pictures she shows, each with what it is and where it came from. */
function Shown({ all, zoom }: { all: ShownPicture[]; zoom: (p: ShownPicture) => void }) {
  const one = all.length === 1;
  return (
    <div className={`shown ${one ? 'one' : ''}`}>
      {all.map((p) => {
        const k = Math.min(1, 440 / p.width, 300 / p.height);
        return (
          <figure key={p.file}>
            <button className="view" title="放大" aria-label={`放大：${p.what}`} onClick={() => zoom(p)} style={one ? { width: Math.max(48, Math.round(p.width * k)), height: 'auto', aspectRatio: `${p.width} / ${p.height}` } : undefined}><img src={`figure://said/${p.file}`} alt="" draggable={false} /></button>
            <figcaption><b>{p.what}</b><From p={p} /></figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** Puts the picture alone on the clipboard, as a PNG: other programs cannot open its address here. */
async function copyPicture(p: ShownPicture): Promise<void> {
  const png = async () => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = `figure://said/${p.file}`;
    await img.decode();
    const c = document.createElement('canvas');
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
    c.getContext('2d')!.drawImage(img, 0, 0);
    return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('not encoded'))), 'image/png'));
  };
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
}

/** What can be done with a picture she showed. */
function About({ p }: { p: ShownPicture }) {
  const [copied, setCopied] = useState('');
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(''), 2000); return () => clearTimeout(t); }, [copied]);
  const copy = () => void copyPicture(p).then(() => setCopied('已複製'), (e) => { console.error(e); setCopied('沒複製成'); });
  return <div className="about-it" style={{ '--shape': p.width / p.height } as React.CSSProperties} onClick={(e) => e.stopPropagation()}><span><b>{p.what}</b><From p={p} /></span><button className="line" onClick={copy}>{copied || '複製'}</button><button className="line" onClick={() => act({ type: 'picture.save', file: p.file })}>另存圖片</button></div>;
}

/** One picture over everything else. */
function Zoom({ p, close }: { p: Picture | ShownPicture; close: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); }
      // the keyboard stays with the picture
      if (e.key !== 'Tab') return;
      const all = [...box.current!.querySelectorAll('button')];
      const at = all.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      all[(at + (e.shiftKey ? all.length - 1 : 1)) % all.length]?.focus();
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); back?.focus(); };
  }, []);
  return <div ref={box} className="zoom" role="dialog" aria-modal="true" aria-label="放大的圖" onClick={close}><img src={`figure://said/${p.file}`} alt="" width={p.width} height={p.height} draggable={false} onClick={(e) => e.stopPropagation()} />{'what' in p && <About p={p} />}<button className="shut" autoFocus aria-label="關閉" title="關閉" onClick={close}><Icon name="close" /></button></div>;
}

function Said({ m, name, live, ask, zoom }: { zoom: (p: Picture | ShownPicture) => void; m: Message; name: string; live: Asking | null; ask: Ask | null }) {
  if (m.who === 'me') return <article className="me" aria-label="你說">{m.about && <small>關於 {m.about}</small>}{m.to && <small className="to"><Icon name="bots" size={15} />交給 {m.to.join('、')}</small>}{m.pictures && <Seen all={m.pictures} zoom={zoom} />}{wordsOf(m) && <p>{wordsOf(m)}</p>}</article>;
  const busy = m.state === 'writing';
  const last = m.parts.at(-1);
  // while helpers are out or a question waits, that says enough
  const still = busy && !live && (!last || last.type === 'ask' || (last.type === 'remind' && !m.parts.some((p) => p.type === 'text')) || (last.type === 'works' && !last.works.some((w) => w.state === 'working' || w.state === 'waiting')));
  return (
    <article className="her" aria-label={`${name}說`}>
      <h3 className="who">{name}</h3>
      {m.parts.map((p, i) => (
        p.type === 'text' ? <div key={i} className="says"><Text>{p.text}</Text></div>
          : p.type === 'pictures' ? <Shown key={i} all={p.pictures} zoom={zoom} />
          : p.type === 'remind' ? <Remind key={i} r={p.remind} />
          : p.type === 'works' ? <Works key={i} works={p.works} />
            // the one that waits stands below everything else, wherever it was asked
            : live && ask && p.asks[0]?.id === ask.id ? null
              : <Fragment key={i}>{p.asks.map((x, k) => <Fragment key={k}>{x.plan && <PlanCard c={x.plan} />}{x.bot && <BotPlan c={x.bot} />}<div className="says"><Text>{x.plan || x.bot ? lastLine(x.question) : x.question}</Text><Step code={x.code} note={x.note} /></div>{x.answer !== null ? <div className="reply">{x.answer}</div> : <p className="aside">{busy && x.id ? '等前面的回答完，就輪到這題。' : '這題沒有回答。'}</p>}</Fragment>)}</Fragment>
      ))}
      {live && ask && <Choices a={live} ask={ask} />}
      {still && <p className="says thinking" role="status"><i /><i /><i /><span>{last?.type === 'works' ? '正在彙整' : '正在想'}</span></p>}
      {m.state === 'stopped' && <p className="aside">你停止了這次回覆。</p>}
      {m.problem && <p className="problem">{m.problem}{/設定/.test(m.problem) && <button className="line" onClick={() => settings('link')}>開啟設定</button>}</p>}
    </article>
  );
}

/** A reminder she set, with the time that is left. */
function Remind({ r }: { r: Reminder }) {
  const [, again] = useState(0);
  const now = Date.now();
  useEffect(() => { if (r.state !== 'set') return; const t = setInterval(() => again((n) => n + 1), 5000); return () => clearInterval(t); }, [r.state]);
  return (
    <section className="remind" data-state={r.state} aria-label="提醒">
      <Icon name="bell" />
      <time>{timeOf(r.at)}</time>
      <span><b>{r.what}</b><small>{r.state === 'due' ? '時間到了' : r.state === 'told' ? '提醒過了' : r.state === 'off' ? '已取消' : `${nearDay(r.at, now)}，${left(r.at - now)}`}</small></span>
      {r.state === 'set' && <button className="line" aria-label={`取消提醒：${r.what}`} onClick={() => act({ type: 'remind.off', id: r.id })}>取消</button>}
    </section>
  );
}

/** How work was shared out and how far everyone is. */
function Works({ works }: { works: Work[] }) {
  const busy = works.some((w) => w.state === 'working' || w.state === 'waiting');
  return (
    <section className="works" aria-label="子機器人的工作">
      <header><Icon name="bots" size={18} />{busy ? `${works.filter((w) => w.state === 'done').length}／${works.length} 完成` : `${works.length} 份工作`}</header>
      <ul>{works.map((w) => <Report key={w.id} w={w} />)}</ul>
    </section>
  );
}

/** How many helpers stand in the list before it scrolls. */
const IN_SIGHT = 3;
/** Keeps the list as tall as its first helpers, however long their words are, so that the buttons below stay where they are. */
function useInSight(count: number) {
  const list = useRef<HTMLUListElement>(null);
  const [tall, setTall] = useState<number>();
  useLayoutEffect(() => {
    const l = list.current!;
    if (count <= IN_SIGHT) { setTall(undefined); return; }
    const seen = [...l.children].slice(0, IN_SIGHT);
    const measure = () => setTall(seen.at(-1)!.getBoundingClientRect().bottom - seen[0]!.getBoundingClientRect().top);
    const o = new ResizeObserver(measure);
    seen.forEach((x) => o.observe(x));
    measure();
    return () => o.disconnect();
  }, [count]);
  return { ref: list, style: { maxHeight: tall } };
}

function Team({ desk, chat, chosen, pick, unread, history, show, talks, showTalks, reminders, showReminders }: { reminders: boolean; showReminders: (on: boolean) => void; talks: boolean; showTalks: (on: boolean) => void; desk: Desk; chat: Chat; chosen: (id: string) => boolean; pick: (id: string) => void; unread: number; history: boolean; show: (history: boolean) => void }) {
  const works = chat.busy ? chat.messages.at(-1)?.parts.flatMap((p) => (p.type === 'works' ? p.works : [])) ?? [] : [];
  const usable = ready(desk.settings.bots);
  const coming = comingOf(desk.reminders).length;
  const inSight = useInSight(desk.settings.bots.length);
  return (
    <aside>
      <h2>子機器人</h2>
      <ul {...inSight}>
        {desk.settings.bots.map((b) => {
          const w = works.filter((x) => x.bot === b.id).at(-1);
          const live = w?.state === 'working';
          const off = !usable.includes(b);
          return (
            <li key={b.id}>
              <button className="bot" disabled={off} data-live={live || undefined} aria-pressed={!off && chosen(b.id)} title={off ? undefined : chosen(b.id) ? `不交給${b.name}` : `交給${b.name}`} onClick={() => pick(b.id)}>
                <b>{b.name}{!live && !off && chosen(b.id) ? <Icon name="check" size={16} /> : <span className="lamp" aria-hidden="true" />}</b>
                <small>{live ? w.doing || '進行中' : off ? (b.on ? '還沒取名字' : '休息中') : b.skill || '還沒寫專長'}</small>
                {!live && !off && <em title={foldersOf(b).join('\n') || undefined}>{canDo(b)}</em>}
              </button>
            </li>
          );
        })}
      </ul>
      {!desk.settings.bots.length && <p className="none">還沒有子機器人。新增後，秘書就能把工作分出去。</p>}
      <button className="plain" onClick={() => settings('bots')}><Icon name={desk.settings.bots.length ? 'sliders' : 'plus'} />{desk.settings.bots.length ? '子機器人' : '新增子機器人'}</button>
      <button className="plain records" aria-pressed={history} onClick={() => show(!history)}><Icon name={history ? 'chat' : 'clock'} /><span>{history ? '回到對話' : '排程紀錄'}</span>{!history && unread > 0 && <em aria-label={`${unread} 份還沒看`}>{unread}</em>}</button>
      <button className="plain records" aria-pressed={reminders} onClick={() => showReminders(!reminders)}><Icon name={reminders ? 'chat' : 'bell'} /><span>{reminders ? '回到對話' : '提醒'}</span>{!reminders && coming > 0 && <em className="count" aria-label={`${coming} 個還沒到`}>{coming}</em>}</button>
      <button className="plain" aria-pressed={talks} onClick={() => showTalks(!talks)}><Icon name={talks ? 'chat' : 'folder'} />{talks ? '回到對話' : '最近項目'}</button>
    </aside>
  );
}

function Talk() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  const [app, setApp] = useState<AppState | null>(null);
  const a = useAsk(chat?.ask ?? null);
  const [draft, setDraft] = useState('');
  const [sure, setSure] = useState(false);
  const [runs, setRuns] = useState<RunLine[]>([]);
  /** What stands beside the helpers. */
  const [page, setPage] = useState<'talk' | 'history' | 'talks' | 'reminders'>('talk');
  const [history, talks, reminders] = [page === 'history', page === 'talks', page === 'reminders'];
  const [from, setFrom] = useState<TalkLine | null>(null);
  /** The report the next words are about. */
  const [about, setAbout] = useState<RunLine | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const to = useMention(ready(desk?.settings.bots ?? []), draft, setDraft, field);
  const low = useRef(true);
  const [zoomed, setZoomed] = useState<Picture | ShownPicture | null>(null);
  const pics = usePictures(!!chat && page === 'talk' && !a.q && !zoomed, () => field.current?.focus());
  useEffect(() => {
    void window.api.desk.load().then(setDesk);
    void window.api.desk.loadChat().then(setChat);
    void window.api.getState().then(setApp);
    void window.api.desk.loadRuns().then(setRuns);
    const off = [window.api.desk.onRuns(setRuns), window.api.desk.on(setDesk), window.api.desk.onChat(setChat), window.api.onState(setApp)];
    return () => off.forEach((f) => f());
  }, []);
  useLayoutEffect(() => { const l = list.current; if (l && low.current) l.scrollTop = l.scrollHeight; }, [chat, a.at, page, pics.any, pics.note]);
  useEffect(() => { if (desk && desk.reading !== null) setPage('history'); }, [desk?.reading]);
  useLayoutEffect(() => { const f = field.current; if (f) { f.style.height = 'auto'; f.style.height = `${Math.min(158, f.scrollHeight)}px`; } }, [draft, page]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  if (!desk || !chat || !app) return null;
  const name = desk.settings.persona.name.trim() || '秘書';
  const link = desk.link;
  const asked = !!a.q;
  const empty = !draft.trim() && (asked || !pics.list.length);
  const say = () => { if (empty || (!asked && (chat.busy || pics.pending))) return; low.current = true; if (asked) a.answer(draft); else { const along = pics.take(); letGo(along); act({ type: 'say', text: draft, ...(along.length ? { pictures: sentOf(along) } : {}), ...(about ? { about: about.id } : from ? { talk: from.id } : {}), ...(to.chosen.length ? { to: to.chosen.map((b) => b.id) } : {}) }); setAbout(null); setFrom(null); to.clear(); } setDraft(''); };
  const status = asked ? '等你回答' : chat.busy ? '正在處理' : link.state === 'ready' ? '可以開始說話' : link.state === 'checking' ? '正在確認連線' : link.state === 'missing' ? '還沒裝 Claude Code' : link.state === 'signedout' ? '還沒登入 Claude' : link.state === 'problem' ? '連線有問題' : '';
  const ideas = ready(desk.settings.bots).length ? ['幫我比較三款降噪耳機，分頭查價格和評價', '把這週要做的事排成一張表', '先寫一封請假信，再請人挑錯'] : ['把這週要做的事排成一張表', '幫我寫一封請假信', '解釋一下什麼是複利'];
  return (
    <div className={`room ${app.secretary.bubble}`}>
      <Team desk={desk} chat={chat} unread={runs.filter((r) => !r.seen && r.end !== null).length} history={history} show={(on) => setPage(on ? 'history' : 'talk')} reminders={reminders} showReminders={(on) => setPage(on ? 'reminders' : 'talk')} talks={talks} showTalks={(on) => setPage(on ? 'talks' : 'talk')} chosen={to.has} pick={(id) => { if (page === 'talk' || !to.has(id)) to.flip(id); setPage('talk'); setTimeout(() => field.current?.focus()); }} />
      {reminders ? <Reminders all={desk.reminders} name={name} /> : talks ? <Talks name={name} ask={(t) => { setFrom(t); setAbout(null); setPage('talk'); low.current = true; }} /> : history ? <History desk={desk} runs={runs} ask={(r) => { setAbout(r); setFrom(null); setPage('talk'); low.current = true; }} /> : <main>
        <header className="top">
          <div className="grow"><h1>{name}</h1><p>{status}</p></div>
          {chat.messages.length > 0 && <button className={`plain ${sure ? 'sure' : ''}`} disabled={chat.busy} onClick={() => { if (!sure) setSure(true); else { setSure(false); act({ type: 'fresh' }); } }}><Icon name={sure ? 'trash' : 'plus'} />{sure ? '清掉這段對話？再按一次' : '新對話'}</button>}
          <button className="plain" onClick={() => settings('secretary')}><Icon name="sliders" />設定</button>
        </header>
        <div className="talk" ref={list} onScroll={(e) => { const l = e.currentTarget; low.current = l.scrollHeight - l.scrollTop - l.clientHeight < 40; }}>
          {!chat.messages.length && (
            <div className="start">
              <h2>{desk.settings.persona.callMe ? `${desk.settings.persona.callMe}，` : ''}有什麼要交代的？</h2>
              <p>直接說就好。需要分工時，{name}會把工作交給子機器人，做完再彙整給你。</p>
              <div className="ideas">{ideas.map((i) => <button key={i} onClick={() => { setDraft(i); field.current?.focus(); }}>{i}</button>)}</div>
              {(link.state === 'missing' || link.state === 'signedout' || link.state === 'problem') && <p className="problem">{link.state === 'missing' ? '要先在這台電腦安裝 Claude Code，才能說話。' : link.state === 'signedout' ? '要先登入 Claude Code，才能說話。' : link.state === 'problem' ? link.note : ''}<button className="line" onClick={() => settings('link')}>開啟設定</button></p>}
            </div>
          )}
          {chat.messages.map((m, i) => <Said key={m.id} zoom={setZoomed} m={m} name={name} live={asked && i === chat.messages.length - 1 ? a : null} ask={chat.ask} />)}
        </div>
        {about && !asked && <p className="about"><Icon name="clock" size={16} /><span>接著問 {about.name} {fullTime(about.at)} 的報告</span><button aria-label="不問這份了" title="不問這份了" onClick={() => setAbout(null)}><Icon name="close" size={16} /></button></p>}
        {from && !asked && <p className="about"><Icon name="chat" size={16} /><span>接著問「{from.title}」這段對話</span><button aria-label="不問這段了" title="不問這段了" onClick={() => setFrom(null)}><Icon name="close" size={16} /></button></p>}
        <form onSubmit={(e) => { e.preventDefault(); say(); }}>
          {!asked && <Choose m={to} wide />}
          <div className="entry" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); field.current?.focus(); } }}>{!asked && <Shots p={pics} />}{!asked && <Chosen m={to} />}<div className="write"><textarea ref={field} autoFocus rows={1} aria-label={`對${name}說`} placeholder={asked ? '或自己說…' : to.chosen.length ? `要${to.chosen.length > 1 ? '它們' : '它'}做什麼？` : ready(desk.settings.bots).length ? `對${name}說，輸入 @ 選子機器人` : `對${name}說…`} value={draft} {...(asked ? { onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => setDraft(e.target.value) } : to.field)}
            // while a character is still being composed, Enter belongs to the input method
            onKeyDown={(e) => { if (e.nativeEvent.isComposing || e.keyCode === 229 || (!asked && to.key(e))) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); say(); } }} />{!asked && <PickPictures p={pics} size={21} className="pic" />}</div></div>
          {asked && draft.trim() ? <button className="go"><Icon name="send" />回答</button> : chat.busy ? <button type="button" className="go halt" onClick={() => act({ type: 'stop' })}><Icon name="stop" />停止</button> : <button className="go" disabled={empty || pics.pending > 0}><Icon name="send" />送出</button>}
        </form>
        {pics.over && <DropHere />}
      </main>}
      {zoomed && <Zoom p={zoomed} close={() => setZoomed(null)} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Talk />);
