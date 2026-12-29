import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import { nearDay, timeOf } from '../../shared/schedule';
import { findTalks, folderName, type TalkLine, type TalkView } from '../../shared/talks';
import { Icon } from '../ui/Icon';
import { Text } from './Text';

const where = (t: TalkLine) => <><Icon name="folder" size={15} /><span title={t.folder}>{folderName(t.folder)}{t.branch && `，${t.branch} 分支`}</span></>;

function Steps({ steps }: { steps: string[] }) {
  return <details className="did"><summary><Icon name="tools" size={16} />做了 {steps.length} 個動作<Icon name="down" size={14} /></summary><ul>{steps.map((s, i) => <li key={i}>{s}</li>)}</ul></details>;
}

/** One talk, to be read. Nothing here changes it. */
function Reading({ t, name, back, ask }: { t: TalkLine; name: string; back: () => void; ask: () => void }) {
  const [view, setView] = useState<TalkView | null | undefined>(undefined);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { void window.api.talks.read(t.id).then(setView); }, [t.id]);
  useLayoutEffect(() => { const l = list.current; if (l) l.scrollTop = l.scrollHeight; }, [view]);
  return (
    <main>
      <header className="top">
        <button className="plain back" aria-label="回到清單" title="回到清單" onClick={back}><Icon name="left" /></button>
        <div className="grow"><h1>{t.title}</h1><p className="where">{where(t)}<span>{nearDay(t.at, Date.now())} {timeOf(t.at)}</span></p></div>
      </header>
      <div className="talk" ref={list}>
        {view === null && <div className="start"><h2>打不開這段對話</h2><p>紀錄可能已經被 Claude Code 清掉了。</p></div>}
        {!!view?.before && <p className="earlier"><button className="line">看更早的內容</button></p>}
        {view?.parts.map((p, i) => (p.type === 'steps' ? <Steps key={i} steps={p.steps} /> : p.type === 'me' ? <article key={i} className="me" aria-label="你說"><p>{p.text}</p></article> : <article key={i} className="her" aria-label="Claude 說"><h3 className="who">Claude</h3><div className="says"><Text>{p.text}</Text></div></article>))}
      </div>
      {view && <footer className="onward"><p>這裡只能看，不會改到原本的對話。</p><button className="line" onClick={() => window.api.talks.open(t.id)}>在終端機繼續</button><button className="go" onClick={ask}><Icon name="chat" />拿去問{name}</button></footer>}
    </main>
  );
}

/** The talks with Claude Code on this computer, day by day. */
export function Talks({ name, ask }: { name: string; ask: (t: TalkLine) => void }) {
  const [all, setAll] = useState<TalkLine[] | null>(null);
  const [words, setWords] = useState('');
  const [folder, setFolder] = useState<string | null>(null);
  const [open, setOpen] = useState<TalkLine | null>(null);
  useEffect(() => { void window.api.talks.list().then(setAll); }, []);
  if (open) return <Reading t={open} name={name} back={() => setOpen(null)} ask={() => ask(open)} />;
  const now = Date.now();
  const folders = [...new Set(all?.map((t) => t.folder))];
  const found = findTalks(all ?? [], words, folder);
  const days: { name: string; talks: TalkLine[] }[] = [];
  for (const t of found) { const d = nearDay(t.at, now); if (days.at(-1)?.name === d) days.at(-1)!.talks.push(t); else days.push({ name: d, talks: [t] }); }
  return (
    <main>
      <header className="top"><div className="grow"><h1>最近項目</h1><p>這台電腦上的 Claude Code 對話</p></div></header>
      <div className="talk history talks">
        {!!all?.length && <div className="find"><input type="search" aria-label="找對話" placeholder="找標題或資料夾" value={words} onChange={(e) => setWords(e.target.value)} /><select aria-label="資料夾" value={folder ?? ''} onChange={(e) => setFolder(e.target.value || null)}><option value="">所有資料夾</option>{folders.map((f) => <option key={f} value={f}>{folderName(f)}</option>)}</select></div>}
        {all && !all.length && <div className="start"><h2>還沒有最近項目</h2><p>在終端機、編輯器或 Claude 桌面版用 Claude Code 聊過的，會出現在這裡。</p></div>}
        {!!all?.length && !found.length && <p className="aside">找不到符合的對話。</p>}
        {days.map((d) => <section key={d.name}><h2>{d.name}</h2><ul>{d.talks.map((t) => <li key={t.id} className="run"><button className="runhead" onClick={() => setOpen(t)}><time>{timeOf(t.at)}</time><span className="named"><b>{t.title}</b><small className="where">{where(t)}</small></span><Icon name="right" size={16} /></button></li>)}</ul></section>)}
      </div>
    </main>
  );
}
