import { useRef, useState } from 'react';
import { clock } from '../../shared/mitigation/calc';
import { readAddress, seats } from '../../shared/mitigation/fflogs';
import { emptyTeam, levelFor } from '../../shared/mitigation/file';
import type { Answer, Fight, Level, Pulled, Report, Timeline } from '../../shared/mitigation/types';
import { Segments } from '../ui/controls';
import { Amount, jobName, Sheet } from './parts';

const hour = (at: number) => { const d = new Date(at); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const today = () => `${new Date().getMonth() + 1}/${new Date().getDate()}`;

export type Imported = Omit<Timeline, 'id' | 'level' | 'changed'>;

/** What is kept of a fight: the chosen people on their places, without their names. */
function build(p: Pulled, on: number[], hp: (number | null)[], name: string): Imported {
  // those who are left out keep their place in a party of eight, only empty
  const all = p.people.length <= 8 ? p.people.map((_, i) => i) : on;
  const at = seats(all.map((i) => p.people[i]!.job)).map((s) => (s === null ? null : all[s]!));
  let n = 0;
  return {
    name, from: 'log', source: '', length: p.length,
    team: emptyTeam().map((none, s) => { const i = at[s]; return i == null ? none : { job: on.includes(i) ? p.people[i]!.job : null, hp: hp[i] ?? 0 }; }),
    hits: p.hits.map((h) => ({ ...h, id: `h${++n}`, taken: at.map((i) => (i === null ? null : h.taken[i] ?? null)) })),
    uses: at.flatMap((i, who) => (i === null || !on.includes(i) ? [] : p.people[i]!.uses.map(({ to, ...u }) => {
      const seat = to === undefined ? -1 : at.indexOf(to);
      return { id: `u${++n}`, who, ...u, ...(seat < 0 ? {} : { to: seat }) };
    }))),
  };
}

export function Import({ levels, start, cancel, done, needKey }: { levels: Level[]; /** The level it was opened from. */ start: string | null; cancel: () => void; done: (t: Imported, level: string, boss: string) => void; needKey: () => void }) {
  const [address, setAddress] = useState('');
  const [report, setReport] = useState<Report | null>(null);
  const [fight, setFight] = useState<Fight | null>(null);
  const [pulled, setPulled] = useState<Pulled | null>(null);
  const [on, setOn] = useState<number[]>([]);
  const [hp, setHp] = useState<(number | null)[]>([]);
  const [busy, setBusy] = useState<'' | 'report' | 'fight'>('');
  const [error, setError] = useState('');
  const [level, setLevel] = useState(start ?? '');
  const [name, setName] = useState(`${today()} 匯入`);
  // an answer that comes late must not replace what was asked for after it
  const turn = useRef(0);

  const ask = async <T,>(what: 'report' | 'fight', work: Promise<Answer<T>>): Promise<T | null> => {
    const mine = ++turn.current;
    setBusy(what);
    setError('');
    const r = await work;
    if (mine !== turn.current) return null;
    setBusy('');
    if (r.ok) return r.value;
    if (r.key) needKey(); else setError(r.error);
    return null;
  };
  const pick = async (code: string, f: Fight) => {
    setFight(f);
    setPulled(null);
    setLevel(levelFor(f.boss, f.savage, levels));
    const p = await ask('fight', window.api.logs.pull(code, f.id));
    if (!p) return;
    setPulled(p);
    setOn(p.people.length <= 8 ? p.people.map((_, i) => i) : []);
    setHp(p.people.map((x) => x.hp || null));
  };
  const read = async (text: string) => {
    setReport(null);
    setFight(null);
    setPulled(null);
    const r = await ask('report', window.api.logs.read(text));
    if (!r) return;
    setReport(r);
    const f = r.fights.find((x) => x.id === r.wanted) ?? (r.fights.length === 1 ? r.fights[0] : undefined);
    if (f) void pick(r.code, f);
  };

  const people = pulled?.people ?? [];
  const all = on.length === people.length;
  const [some, setSome] = useState(false);
  const times = on.reduce((n, i) => n + people[i]!.uses.length, 0);
  const flip = (i: number) => { setSome(true); setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i].sort((a, b) => a - b)); };
  const nothing = people.length > 0 && people.every((p) => !p.uses.length);

  return (
    <Sheet title="匯入 FFLogs 紀錄">
      <form onSubmit={(e) => { e.preventDefault(); if (address.trim()) void read(address); }}>
        <label className="field" htmlFor="address">報告網址</label>
        <div className="address"><input id="address" autoFocus spellCheck={false} placeholder="https://www.fflogs.com/reports/…" value={address} onChange={(e) => setAddress(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (readAddress(t)) { e.preventDefault(); setAddress(t); void read(t); } }} /><button className="line" disabled={!address.trim() || busy === 'report'}>{report ? '重新讀取' : '讀取'}</button></div>
        <small>網址裡有指定戰鬥時，會直接選好那一場。</small>
      </form>
      {error && <p className="bad" role="alert">{error}</p>}
      {busy === 'report' && <p role="status">正在讀這份報告…</p>}
      {report && (
        <section><h2>選一場</h2>
          <div className="fights" role="radiogroup" aria-label="選一場">
            {report.fights.map((f) => (
              <button key={f.id} role="radio" aria-checked={f === fight} onClick={() => void pick(report.code, f)}>
                <b className="num">{clock(f.length)}</b><span className="boss">{levelFor(f.boss, f.savage, levels)}</span><span className={f.kill ? 'grow kill' : 'grow'}>{f.kill ? '通關' : `滅團${f.left === null ? '' : `，王剩 ${Math.round(f.left)}%`}`}</span><time>{hour(f.at)}</time>
              </button>
            ))}
          </div>
        </section>
      )}
      {busy === 'fight' && <p role="status">正在讀這一場的減傷和傷害…</p>}
      {pulled && fight && (
        <form onSubmit={(e) => { e.preventDefault(); if (level.trim()) done(build(pulled, on, hp, name.trim() || '未命名'), level.trim(), fight.boss); }}>
          <section><h2>要匯入誰的減傷，滿血是多少</h2>
            {people.length <= 8 && <Segments label="匯入範圍" value={some || !all ? 'some' : 'all'} options={[{ id: 'all', name: `全部 ${people.length} 人` }, { id: 'some', name: '指定對象' }]} onChange={(v) => { setSome(v === 'some'); if (v === 'all') setOn(people.map((_, i) => i)); }} />}
            {people.length > 8 && <p>這一場有 {people.length} 人，最多選 8 人。</p>}
            <div className="people">
              {people.map((p, i) => (
                <div key={i} data-on={on.includes(i) || undefined}>
                  <label><input type="checkbox" checked={on.includes(i)} disabled={!on.includes(i) && on.length >= 8} onChange={() => flip(i)} /><span><b>{jobName(p.job)}</b><small>{p.name}</small></span></label>
                  <span>滿血</span><Amount label={`${jobName(p.job)}的滿血量`} value={hp[i] ?? null} onChange={(n) => setHp(hp.map((x, k) => (k === i ? n : x)))} />
                </div>
              ))}
            </div>
            <div className="card" role="status">
              <div>{on.length ? `匯入 ${on.length} 人的減傷，共 ${times} 次。${on.length < Math.min(8, people.length) ? '其他人先空著，之後可以自己補。' : ''}` : '還沒選人，只會匯入王的招式。'}</div>
              {nothing && <div className="bad">這份紀錄裡認不出任何減傷技能。匯入後只有王的招式，減傷要自己排。</div>}
              <small>王的招式和傷害也會讀進來。紀錄裡有血量會先填好，可以自己改。玩家名字不會存。</small>
            </div>
          </section>
          <div className="two">
            <label className="field">放在哪個關卡<input list="levels" maxLength={40} value={level} onChange={(e) => setLevel(e.target.value)} /><small>依紀錄自動判斷，可以改。</small></label>
            <label className="field">存檔名稱<input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><small>存成新的一份，不會蓋掉原本的。</small></label>
            <datalist id="levels">{levels.map((l) => <option key={l.id} value={l.name} />)}</datalist>
          </div>
          <div className="ends"><button type="button" className="line" onClick={cancel}>取消</button><button className="primary" disabled={!level.trim()}>匯入並打開</button></div>
        </form>
      )}
      {!pulled && <div className="ends"><button className="line" onClick={cancel}>取消</button></div>}
    </Sheet>
  );
}
