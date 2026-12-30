import { useEffect, useRef, useState } from 'react';
import { comingOf, dueOf, left, type Reminder } from '../../shared/remind';
import { dateOf, nearDay, timeOf } from '../../shared/schedule';
import { Icon } from '../ui/Icon';

const act = window.api.desk.do;
const SOON = [{ min: 5, name: '5 分鐘後' }, { min: 10, name: '10 分鐘後' }, { min: 30, name: '30 分鐘後' }, { min: 60, name: '1 小時後' }];

/** What to be reminded of and when: for a new one, or for one that is changed. */
function Form({ r, close, save }: { r: Reminder | null; close: () => void; save: (what: string, at: number) => void }) {
  const first = r?.at ?? Date.now() + 10 * 60_000;
  const [what, setWhat] = useState(r?.what ?? '');
  const [date, setDate] = useState(dateOf(new Date(first)));
  const [time, setTime] = useState(timeOf(first));
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const at = new Date(`${date}T${time}`).getTime();
  const past = !(at > Date.now());
  const soon = (min: number) => { const t = Date.now() + min * 60_000; setDate(dateOf(new Date(t))); setTime(timeOf(t)); };
  return (
    <form className="remindform" onSubmit={(e) => { e.preventDefault(); if (what.trim() && !past) save(what.trim(), at); }} onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) close(); }}>
      <label className="wide">提醒什麼<input ref={field} type="text" maxLength={200} value={what} placeholder="例如：關火" onChange={(e) => setWhat(e.target.value)} /></label>
      <label>哪一天<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label>幾點<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <div className="soon" role="group" aria-label="從現在算">{SOON.map((s) => <button type="button" key={s.min} onClick={() => soon(s.min)}>{s.name}</button>)}</div>
      <footer><p role="status">{past ? '這個時間已經過了' : `${nearDay(at, Date.now())} ${timeOf(at)}，${left(at - Date.now())}`}</p><button type="button" className="line" onClick={close}>{r ? '不改了' : '先不要'}</button><button className="save" disabled={!what.trim() || past}>{r ? '存好' : '新增'}</button></footer>
    </form>
  );
}

/** Every reminder in one place: what is still to come, and what was lately. */
export function Reminders({ all, name }: { all: Reminder[]; name: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [, again] = useState(0);
  useEffect(() => { const t = setInterval(() => again((n) => n + 1), 5000); return () => clearInterval(t); }, []);
  const now = Date.now();
  const due = dueOf(all);
  const coming = comingOf(all);
  const over = all.filter((r) => r.state === 'told' || r.state === 'off').sort((a, b) => b.at - a.at);
  const days: { name: string; list: Reminder[] }[] = due.length ? [{ name: '時間到了', list: due }] : [];
  for (const r of coming) { const d = nearDay(r.at, now); if (days.at(-1)?.name === d) days.at(-1)!.list.push(r); else days.push({ name: d, list: [r] }); }
  const row = (r: Reminder) => (open === r.id && r.state === 'set' ? <li key={r.id} className="run"><Form r={r} close={() => setOpen(null)} save={() => setOpen(null)} /></li> : (
    <li key={r.id} className="run" data-remind={r.state}>
      <time>{timeOf(r.at)}</time>
      <span className="named"><b>{r.what}</b><small>{r.state === 'set' ? left(r.at - now) : r.state === 'due' ? '等你按「知道了」' : r.state === 'told' ? '提醒過了' : '已取消'}</small></span>
      {r.state === 'set' && <><button className="line" aria-label={`修改提醒：${r.what}`} onClick={() => setOpen(r.id)}>修改</button><button className="line" aria-label={`取消提醒：${r.what}`} onClick={() => act({ type: 'remind.off', id: r.id })}>取消</button></>}
      {r.state === 'due' && <><button className="line" onClick={() => act({ type: 'remind.later', id: r.id })}>5 分鐘後再說</button><button className="line" onClick={() => act({ type: 'remind.seen', id: r.id })}>知道了</button></>}
    </li>
  ));
  return (
    <main>
      <header className="top"><div className="grow"><h1>提醒</h1><p>{coming.length ? `${coming.length} 個還沒到` : '現在沒有提醒'}</p></div>
        <button className="plain" onClick={() => setOpen('new')}><Icon name="plus" />新增提醒</button></header>
      <div className="talk history reminders">
        {open === 'new' && <section className="fresh"><Form r={null} close={() => setOpen(null)} save={() => setOpen(null)} /></section>}
        {!all.length && open !== 'new' && <div className="start"><h2>還沒有提醒</h2><p>跟{name}說「10 分鐘後提醒我關火」，或按右上角的「新增提醒」。</p></div>}
        {days.map((d) => <section key={d.name}><h2>{d.name}</h2><ul>{d.list.map(row)}</ul></section>)}
        {over.length > 0 && <section><h2>最近結束的</h2><ul>{over.map(row)}</ul></section>}
      </div>
    </main>
  );
}
