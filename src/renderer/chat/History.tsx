import { useEffect, useRef, useState } from 'react';
import type { Desk } from '../../shared/secretary';
import { KEEP_DAYS, nearDay, outcome, timeOf, type RunLine } from '../../shared/schedule';
import { Icon } from '../ui/Icon';
import { Text } from './Text';

const act = window.api.desk.do;

function Entry({ r, open, toggle, ask, can }: { r: RunLine; open: boolean; toggle: () => void; ask: () => void; can: boolean }) {
  const [report, setReport] = useState<string | null>(null);
  const me = useRef<HTMLLIElement>(null);
  const live = r.end === null;
  useEffect(() => { if (open) void window.api.desk.report(r.id).then(setReport); }, [open, r.end]);
  useEffect(() => { if (open && !live && !r.seen) act({ type: 'run.seen', id: r.id }); }, [open, live, r.seen]);
  useEffect(() => { if (open && report !== null) me.current?.scrollIntoView({ block: 'nearest' }); }, [open, report !== null]);
  const failed = r.state === 'failed';
  const again = can && !live && <button className="line" onClick={() => act({ type: 'run.again', id: r.id })}>再做一次</button>;
  return (
    <li ref={me} className="run" data-state={r.state} data-new={(!r.seen && !live) || undefined}>
      <div className="runline">
        <button className="runhead" aria-expanded={open} disabled={r.state === 'missed'} onClick={toggle}>
          <time>{timeOf(r.at)}</time><b>{r.name}</b><span className="what">{r.task.replace(/\s+/g, ' ')}</span>
          <span className="state"><i className="lamp" aria-hidden="true" />{outcome(r)}</span>
        </button>
        {live ? <button className="line" onClick={() => act({ type: 'run.stop', id: r.id })}>停止</button> : failed && !open && again}
      </div>
      {open && <div className="runbody">
        {report ? <Text>{report}</Text> : <p className="aside">{live ? '還在做，做完報告會出現在這裡。' : report === null ? '' : '沒有留下報告。'}</p>}
        {r.changed.length > 0 && <><h4>改了 {r.changed.length} 個檔案</h4><ul className="files">{r.changed.map((f) => <li key={f}>{f}</li>)}</ul></>}
        <details><summary>交代的工作</summary><p>{r.task}</p>{r.folder && <p>工作目錄：{r.folder}</p>}</details>
        {!live && <div className="runacts">{!!report && r.state === 'done' && <button className="line" onClick={ask}>接著問</button>}{again}</div>}
      </div>}
    </li>
  );
}

/** What the helpers did by the clock, day by day. */
export function History({ desk, runs, ask }: { desk: Desk; runs: RunLine[]; ask: (r: RunLine) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  // the one that was asked for from outside opens by itself
  useEffect(() => { if (desk.reading === null) return; if (desk.reading) setOpen(desk.reading); act({ type: 'run.opened' }); }, [desk.reading]);
  const now = Date.now();
  const days: { name: string; runs: RunLine[] }[] = [];
  for (const r of runs) { const name = nearDay(r.at, now); if (days.at(-1)?.name === name) days.at(-1)!.runs.push(r); else days.push({ name, runs: [r] }); }
  return (
    <main>
      <header className="top"><div className="grow"><h1>排程紀錄</h1><p>留最近 {KEEP_DAYS} 天</p></div>
        <button className="plain" onClick={() => window.api.send({ type: 'settings.open', page: 'plans' })}><Icon name="sliders" />管理排程</button></header>
      <div className="talk history">
        {!runs.length && <div className="start"><h2>還沒有紀錄</h2><p>排好的工作做完以後，報告會留在這裡。</p></div>}
        {days.map((d) => <section key={d.name}><h2>{d.name}</h2><ul>{d.runs.map((r) => <Entry key={r.id} r={r} open={open === r.id} toggle={() => setOpen(open === r.id ? null : r.id)} ask={() => ask(r)} can={desk.settings.bots.some((b) => b.id === r.bot && b.on)} />)}</ul></section>)}
      </div>
    </main>
  );
}
