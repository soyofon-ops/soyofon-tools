import { useEffect, useRef, useState } from 'react';
import { comingOf, dueOf, FAR, left, MAX_REMINDERS, overOf, type Reminder } from '../../shared/remind';
import { dateOf, nearDay, timeOf } from '../../shared/schedule';
import { Icon } from '../ui/Icon';

const act = window.api.desk.do;
const SOON = [{ min: 5, name: '5 分鐘後' }, { min: 10, name: '10 分鐘後' }, { min: 30, name: '30 分鐘後' }, { min: 60, name: '1 小時後' }];

/** What to be reminded of and when: for a new one, or for one that is changed. */
function Form({ r, close, save }: { r: Reminder | null; close: () => void; save: (what: string, at: number) => void }) {
  // to the second: "in five minutes" is not cut to the full minute
  const [exact, setExact] = useState(() => r?.at ?? Date.now() + 10 * 60_000);
  const [what, setWhat] = useState(r?.what ?? '');
  const [date, setDate] = useState(dateOf(new Date(exact)));
  const [time, setTime] = useState(timeOf(exact));
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  const at = date === dateOf(new Date(exact)) && time === timeOf(exact) ? exact : new Date(`${date}T${time}`).getTime();
  const no = Number.isNaN(at) ? '日期或時間還沒填好' : at <= Date.now() ? '這個時間已經過了' : at - Date.now() > FAR ? '最多設到一年後' : null;
  const soon = (min: number) => { const t = Date.now() + min * 60_000; setExact(t); setDate(dateOf(new Date(t))); setTime(timeOf(t)); };
  return (
    <form className="remindform" onSubmit={(e) => { e.preventDefault(); if (what.trim() && !no) save(what.trim(), at); }} onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) close(); }}>
      <label className="wide">提醒什麼<input ref={field} type="text" maxLength={200} value={what} placeholder="例如：關火" onChange={(e) => setWhat(e.target.value)} /></label>
      <label>哪一天<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label>幾點<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
      <div className="soon" role="group" aria-label="從現在算">{SOON.map((s) => <button type="button" key={s.min} onClick={() => soon(s.min)}>{s.name}</button>)}</div>
      <footer><p role="status">{no ?? `${nearDay(at, Date.now())} ${timeOf(at)}，${left(at - Date.now())}`}</p><button type="button" className="line" onClick={close}>{r ? '不改了' : '先不要'}</button><button className="save" disabled={!what.trim() || !!no}>{r ? '存好' : '新增'}</button></footer>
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
  const over = overOf(all, now);
  const full = coming.length >= MAX_REMINDERS;
  // one that rang while it was being changed is not changed any more
  const gone = open !== null && open !== 'new' && !coming.some((r) => r.id === open);
  useEffect(() => { if (gone) setOpen(null); }, [gone]);
  const days: { name: string; list: Reminder[] }[] = due.length ? [{ name: '時間到了', list: due }] : [];
  for (const r of coming) { const d = nearDay(r.at, now); if (days.at(-1)?.name === d) days.at(-1)!.list.push(r); else days.push({ name: d, list: [r] }); }
  const row = (r: Reminder) => (open === r.id && r.state === 'set' ? <li key={r.id} className="run"><Form r={r} close={() => setOpen(null)} save={(what, at) => { act({ type: 'remind.set', id: r.id, what, at }); setOpen(null); }} /></li> : (
    <li key={r.id} className="run" data-remind={r.state}>
      <time>{timeOf(r.at)}</time>
      <span className="named"><b>{r.what}</b><small>{r.state === 'set' ? left(r.at - now) : r.state === 'due' ? '等你按「知道了」' : r.state === 'told' ? '提醒過了' : '已取消'}</small></span>
      {r.state === 'set' && <><button className="line" aria-label={`修改提醒：${r.what}`} onClick={() => setOpen(r.id)}>修改</button><button className="line" aria-label={`取消提醒：${r.what}`} onClick={() => act({ type: 'remind.off', id: r.id })}>取消</button></>}
      {r.state === 'due' && <><button className="line" onClick={() => act({ type: 'remind.later', id: r.id })}>5 分鐘後再說</button><button className="line" onClick={() => act({ type: 'remind.seen', id: r.id })}>知道了</button></>}
    </li>
  ));
  return (
    <main>
      <header className="top"><div className="grow"><h1>提醒</h1><p>{[due.length ? `${due.length} 個時間到了` : '', coming.length ? `${coming.length} 個還沒到` : ''].filter(Boolean).join('，') || '現在沒有提醒'}</p></div>
        <button className="plain" disabled={full} title={full ? `最多 ${MAX_REMINDERS} 個，先取消一些` : undefined} onClick={() => setOpen('new')}><Icon name="plus" />新增提醒</button></header>
      <div className="talk history reminders">
        {open === 'new' && <section className="fresh"><Form r={null} close={() => setOpen(null)} save={(what, at) => { act({ type: 'remind.add', what, at }); setOpen(null); }} /></section>}
        {!days.length && !over.length && open !== 'new' && <div className="start"><h2>還沒有提醒</h2><p>跟{name}說「10 分鐘後提醒我關火」，或按右上角的「新增提醒」。</p></div>}
        {days.map((d) => <section key={d.name}><h2>{d.name}</h2><ul>{d.list.map(row)}</ul></section>)}
        {over.length > 0 && <section><h2>最近結束的</h2><ul>{over.map(row)}</ul></section>}
      </div>
    </main>
  );
}
