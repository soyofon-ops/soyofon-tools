import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ready, type Bot, type DeskCommand } from '../../shared/secretary';
import { dateOf, fullTime, lacks, MAX_PLANS, nearDay, nextTimes, outcome, readTime, sayWhen, timeOf, timeText, weekday, type Plan, type RunLine, type When } from '../../shared/schedule';
import type { AppState } from '../../shared/types';
import { Icon } from '../ui/Icon';
import { Segments, Switch } from '../ui/controls';
import { useDesk, useDraft, useRuns } from './useDesk';

const act = window.api.desk.do;
const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** The present time, looked at now and then. */
function useMinute(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  return now;
}

function Week({ plans, bots, now }: { plans: Plan[]; bots: Bot[]; now: number }) {
  const today = new Date(now);
  const name = (p: Plan) => bots.find((b) => b.id === p.bot)?.name || '子機器人';
  const start = (i: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i).getTime();
  const next = plans.flatMap((p) => nextTimes(p.when, now, 1).map((t) => ({ t, p }))).sort((a, b) => a.t - b.t)[0];
  return (
    <section aria-label="未來七天">
      <div className="weekhead"><h2>未來七天</h2><span>{next ? `下一個：${nearDay(next.t, now)} ${timeOf(next.t)}，${name(next.p)}` : '沒有開著的排程'}</span></div>
      <ol className="week">
        {Array.from({ length: 7 }, (_, i) => {
          const from = Math.max(now, start(i) - 1);
          // several times on one day stand as one
          const all = plans.map((p) => ({ p, times: nextTimes(p.when, from, 30, start(i + 1) - 1) })).filter((x) => x.times.length).sort((a, b) => a.times[0]! - b.times[0]!);
          const d = new Date(start(i));
          return (
            <li key={i} data-today={i === 0 || undefined}>
              <b>{i === 0 ? '今天' : `${weekday(d.getDay())[1]} ${i === 1 || d.getDate() > 1 ? d.getDate() : `${d.getMonth() + 1}/1`}`}</b>
              {all.slice(0, 4).map(({ p, times }) => <div key={p.id} title={p.task}><time>{timeOf(times[0]!)}</time><span>{name(p)}{times.length > 1 && `，${times.length} 次`}</span></div>)}
              {all.length > 4 && <small>還有 {all.length - 4} 個</small>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Line({ p, bot, last, now }: { p: Plan; bot: Bot | undefined; last: RunLine | undefined; now: number }) {
  const next = nextTimes(p.when, now, 1)[0];
  const lack = p.draft ? '還沒排好' : !bot ? '子機器人刪掉了，選另一個' : p.on && !bot.on ? `${bot.name}休息中，到時候不會做` : p.on ? lacks(p, now) : null;
  const live = last && last.end === null;
  const bad = !!lack || (p.on && last?.state === 'failed');
  const lastly = last && `${live ? '' : `${nearDay(last.at, now)} ${timeOf(last.at)} `}${last.state === 'failed' ? `沒完成：${outcome(last)}` : outcome(last)}`;
  const words = lack ?? (live ? lastly : !p.on ? (p.when.repeat === 'once' && last ? lastly : '已暫停') : lastly ?? (next ? `第一次：${nearDay(next, now)} ${timeOf(next)}` : ''));
  const text = bot?.name || '子機器人';
  return (
    <li className="plan" data-off={!p.on || undefined}>
      <button className="planopen" onClick={() => act({ type: 'plan.open', id: p.id })}>
        <span className="time"><b>{timeText(p.when)}</b><small>{sayWhen(p.when)}</small></span>
        <span className="job"><b>{text}</b><span>{p.task.replace(/\s+/g, ' ') || '（還沒寫工作）'}</span><small data-lamp={live ? 'live' : bad ? 'bad' : p.on && last?.state === 'done' ? 'good' : 'idle'}>{words}</small></span>
      </button>
      {!p.draft && <Switch label={`使用${text}${sayWhen(p.when)}的排程`} on={p.on} disabled={!p.on && (!bot || !!lacks(p, now))} onChange={(on) => act({ type: 'plan.set', id: p.id, patch: { on } })} />}
    </li>
  );
}

/** A time that is typed. What cannot be read goes back to what was there. */
function Time({ label, value, onChange, small }: { label: string; value: string; onChange: (t: string) => void; small?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const good = text === null || readTime(text) !== null;
  const done = () => { const t = text !== null && readTime(text); if (t && t !== value) onChange(t); setText(null); };
  return <input className={`clock ${small ? 'small' : ''}`} type="text" inputMode="numeric" maxLength={5} aria-label={label} aria-invalid={!good} value={text ?? value} onFocus={(e) => e.target.select()} onChange={(e) => { setText(e.target.value); const t = /^\d\d:\d\d$/.test(e.target.value) && readTime(e.target.value); if (t) onChange(t); }} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') done(); }} />;
}

/** Nobody is there to say yes. */
const ALONE: Record<Bot['mode'], string> = {
  manual: '。改檔案和執行指令要你同意，所以排程時不會做，會寫在報告裡。',
  edits: '，而且會在你不在的時候直接改檔案，重要的目錄先備份。執行指令要你同意，所以排程時不會做。',
  plan: '，只看不改，把要怎麼做寫成計畫。',
  auto: '，而且會在你不在的時候改檔案和執行指令，由 Claude 自己判斷。重要的目錄先備份。',
};
const WHAT = (b: Bot): string => (b.folder
  ? `只做「${b.folder.split(/[\\/]/).filter(Boolean).at(-1) ?? b.folder}」裡的工作${ALONE[b.mode]}`
  : b.ability === 'web' ? '可以上網查，會附上來源。' : '只靠想，不碰外面的東西。');

function Edit({ p, bots, runs, app, now }: { p: Plan; bots: Bot[]; runs: RunLine[]; app: AppState; now: number }) {
  const set = (patch: Extract<DeskCommand, { type: 'plan.set' }>['patch']) => act({ type: 'plan.set', id: p.id, patch });
  const when = (patch: Partial<When>) => set({ when: patch });
  const [task, setTask, taskDone] = useDraft(p.task, (v) => set({ task: v }));
  const [sure, setSure] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  // the list may have been scrolled down
  useLayoutEffect(() => { top.current?.closest('main')?.scrollTo(0, 0); }, []);
  const w = p.when;
  const bot = bots.find((b) => b.id === p.bot);
  const live = runs.find((r) => r.plan === p.id && r.end === null);
  const next = nextTimes(w, now, 3);
  const lack = !bot ? '選一個子機器人' : lacks({ ...p, task }, now);
  const usable = bots.filter((b) => b.name.trim() && (b.on || b.id === p.bot));
  const done = () => { taskDone(); act({ type: 'plan.done', id: p.id }); };
  return (
    <div className="editing" ref={top}>
      <div className="editbar"><button className="back" onClick={() => { taskDone(); act({ type: 'plan.open', id: null }); }}><Icon name="left" />所有排程</button>
        {live ? <button className="line soft" onClick={() => act({ type: 'run.stop', id: live.id })}>正在做，停止</button> : <button className="line soft" disabled={!task.trim() || !bot} onClick={() => { taskDone(); act({ type: 'plan.run', id: p.id }); }}>現在就做一次</button>}</div>
      <section aria-label="誰來做"><h2>誰來做</h2>
        {usable.length > 0 && <div className="chips">{usable.map((b) => <button key={b.id} aria-pressed={b.id === p.bot} onClick={() => set({ bot: b.id })}>{b.name}</button>)}</div>}
        <p className={`hint under ${bot ? '' : 'bad'}`}>{bot ? (bot.on ? WHAT(bot) : `${bot.name}關掉了，到時候不會做。`) : usable.length ? '原本的子機器人刪掉了，選另一個。' : <>還沒有能用的子機器人。<button className="inline" onClick={() => window.api.send({ type: 'settings.open', page: 'bots' })}>先新增一個</button></>}</p>
      </section>
      <section><label className="task"><h2>交代的工作</h2><textarea rows={3} maxLength={5000} value={task} autoFocus={p.draft && !p.task} placeholder="例如：看遊戲官方網站，整理從上次到現在的新公告。每則一句話，附上連結。" onChange={(e) => setTask(e.target.value)} onBlur={taskDone} /></label>
        <p className="hint under">它做的時候沒辦法問你，所以要寫清楚範圍，還有做到什麼程度算完成。從第二次起，它看得到自己上次的報告。</p></section>
      <section aria-label="什麼時候"><h2>什麼時候</h2>
        <div className="rhythm"><Segments label="多久一次" value={w.repeat} options={[{ id: 'once', name: '只做一次' }, { id: 'daily', name: '每天' }, { id: 'weekly', name: '每週' }, { id: 'hours', name: '每隔幾小時' }]} onChange={(repeat) => when({ repeat })} /></div>
        <div className="moment">
          {w.repeat === 'once' && <input className="date" type="date" aria-label="日期" min={dateOf(new Date(now))} value={w.date} onChange={(e) => { if (e.target.value) when({ date: e.target.value }); }} />}
          {w.repeat === 'weekly' && <div className="days" role="group" aria-label="星期幾">{WEEK.map((d) => <button key={d} aria-pressed={w.days.includes(d)} aria-label={weekday(d)} onClick={() => when({ days: w.days.includes(d) ? w.days.filter((x) => x !== d) : [...w.days, d] })}>{weekday(d)[1]}</button>)}</div>}
          {w.repeat !== 'hours' ? <Time label="時間" value={w.time} onChange={(time) => when({ time })} /> : <>
            <span>每</span>
            <div className="step"><button aria-label="少一小時" disabled={w.every <= 1} onClick={() => when({ every: w.every - 1 })}><Icon name="minus" /></button><span>{w.every} 小時</span><button aria-label="多一小時" disabled={w.every >= 12} onClick={() => when({ every: w.every + 1 })}><Icon name="plus" /></button></div>
            <span>一次，從</span><Time small label="從幾點" value={w.from} onChange={(from) => when({ from })} /><span>到</span><Time small label="到幾點" value={w.to} onChange={(to) => when({ to })} />
          </>}
        </div>
        <div className="coming" role="status">{next.length ? <><b>{next.length > 1 ? '接下來' : '到時候'}</b>{next.map((t) => <span key={t}>{fullTime(t)}</span>)}</> : <span className="bad">{lacks({ ...p, task: '-' }, now)}</span>}</div>
      </section>
      <section className="after">
        <div className="row"><div className="grow">錯過了<small>那時候電腦關著或在睡眠</small></div><div className="two"><Segments label="錯過了" value={p.catchUp ? 'yes' : 'no'} options={[{ id: 'yes', name: '補做一次' }, { id: 'no', name: '跳過' }]} onChange={(v) => set({ catchUp: v === 'yes' })} /></div></div>
        <div className="row"><div className="grow">做完以後<small>{!p.tell ? '沒完成的話還是會說' : app.secretary.visible && app.secretary.words ? '玩遊戲全螢幕時，會等你離開再說' : `${app.helper.name}不在桌面上時，改用系統通知`}</small></div><div className="two"><Segments label="做完以後" value={p.tell ? 'yes' : 'no'} options={[{ id: 'yes', name: '用氣泡說' }, { id: 'no', name: '只留紀錄' }]} onChange={(v) => set({ tell: v === 'yes' })} /></div></div>
      </section>
      <div className="editend"><button className={`line ${sure ? 'danger' : 'soft'}`} onBlur={() => setSure(false)} onClick={() => (sure ? act({ type: 'plan.remove', id: p.id }) : setSure(true))}>{sure ? '確定刪除這個排程' : '刪除'}</button>
        <span>{p.draft ? lack ?? '按「開始使用」後才會照時間做' : ''}</span>
        <button className="line full" disabled={p.draft && !!lack} onClick={done}>{p.draft ? '開始使用' : '完成'}</button></div>
    </div>
  );
}

export function PlansPage({ app }: { app: AppState }) {
  const desk = useDesk();
  const runs = useRuns();
  const now = useMinute();
  // the list is what one comes back to
  useEffect(() => () => act({ type: 'plan.open', id: null }), []);
  if (!desk) return null;
  const { plans, bots } = desk.settings;
  const open = plans.find((p) => p.id === desk.editing);
  if (open) return <Edit key={open.id} p={open} bots={bots} runs={runs} app={app} now={now} />;
  const full = plans.length >= MAX_PLANS;
  const add = <button className="line add" disabled={full} onClick={() => act({ type: 'plan.add' })}><Icon name="plus" />{full ? `最多 ${MAX_PLANS} 個` : '新增排程'}</button>;
  const unread = runs.filter((r) => !r.seen && r.end !== null).length;
  if (!plans.length) return (
    <section className="noplans">
      <h2>讓子機器人照時間做事</h2>
      <p className="hint">例如平日早上看一下有什麼新公告、每週日把筆記整理成一頁。做完{app.helper.name}會告訴你，報告也會留著。</p>
      {ready(bots).length ? add : <p className="hint bad">要先有開著的子機器人。<button className="inline" onClick={() => window.api.send({ type: 'settings.open', page: 'bots' })}>去新增</button></p>}
      <p className="hint after">也可以直接跟{app.helper.name}說，例如「每天早上八點半，請{ready(bots)[0]?.name ?? '小研'}看一下新聞」。</p>
    </section>
  );
  const live = plans.filter((p) => p.on && bots.some((b) => b.id === p.bot && b.on));
  return (
    <>
      <Week plans={live} bots={bots} now={now} />
      <section aria-label="所有排程">
        <ul className="plans">{plans.map((p) => <Line key={p.id} p={p} bot={bots.find((b) => b.id === p.bot)} last={runs.find((r) => r.plan === p.id && r.state !== 'missed')} now={now} />)}</ul>
        <div className="planend">{add}{runs.length > 0 && <button className="inline" onClick={() => act({ type: 'run.open', id: '' })}>看排程紀錄{unread > 0 && `（${unread} 份沒看）`}</button>}</div>
        <p className="hint after">這台電腦開著、程式在執行時才會做。每次都會用到你的 Claude 用量。</p>
      </section>
    </>
  );
}
