import { useContext, useState } from 'react';
import { changeJob, SLOTS } from '../../shared/mitigation/calc';
import { mitigationsOf } from '../../shared/mitigation/skills';
import type { Level, Timeline } from '../../shared/mitigation/types';
import { Amount, JOB_LIST, jobName, Shared, Sheet } from './parts';

export function Edit({ timeline, level, levels, fresh, cancel, done }: { timeline: Timeline; level: string; levels: Level[]; /** It was only just made. */ fresh: boolean; cancel: () => void; done: (t: Timeline, level: string) => void }) {
  const { edits } = useContext(Shared);
  const [name, setName] = useState(timeline.name);
  const [place, setPlace] = useState(level);
  const [team, setTeam] = useState(timeline.team);
  const put = (i: number, patch: Partial<Timeline['team'][number]>) => setTeam(team.map((m, k) => (k === i ? { ...m, ...patch } : m)));

  let next: Timeline = { ...timeline, name: name.trim() || '未命名', team: timeline.team.map((m, i) => ({ ...m, hp: team[i]!.hp })) };
  const notes: string[] = [];
  timeline.team.forEach((was, i) => {
    const { job } = team[i]!;
    if (job === was.job) return;
    const r = changeJob(next, i, job, mitigationsOf(job, edits));
    next = r.timeline;
    if (!was.job) return;
    const [a, b] = [jobName(was.job), jobName(job)];
    notes.push(job === null ? `${a}改成空著：${r.lost ? '這個人的減傷會拿掉。' : '這個人沒有排減傷。'}`
      : `${a}換成${b}：${r.kept.length ? `${r.kept.join('、')}會留在原本的時間${r.lost ? `，${a}的其他減傷會拿掉` : ''}。` : r.lost ? `${a}的減傷會拿掉，再排${b}的。` : '這個人還沒排減傷。'}`);
  });
  return (
    <Sheet title={fresh ? '這一份要排哪些職業？' : '編輯職業和資訊'} note={fresh ? '之後隨時可以改。滿血量填了，才看得到每一招打完剩多少血。' : '匯入和手排的紀錄都能改。只改你存的這一份，不會動到 FFLogs。'}>
      <form onSubmit={(e) => { e.preventDefault(); if (place.trim()) done(next, place.trim()); }}>
        <div className="two">
          <label className="field">名稱<input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field">關卡<input list="levels" maxLength={40} value={place} onChange={(e) => setPlace(e.target.value)} /></label>
          <datalist id="levels">{levels.map((l) => <option key={l.id} value={l.name} />)}</datalist>
        </div>
        <section><h2>隊伍職業和滿血量</h2>
          <div className="team">
            {team.map((m, i) => (
              <div key={i}><span>{SLOTS[i]}</span>
                <select aria-label={`${SLOTS[i]}的職業`} data-changed={m.job !== timeline.team[i]!.job || undefined} value={m.job ?? ''} onChange={(e) => put(i, { job: e.target.value || null })}>
                  <option value="">空著</option>
                  {JOB_LIST.map((r) => <optgroup key={r.role} label={r.role}>{r.jobs.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}</optgroup>)}
                </select>
                <Amount label={`${SLOTS[i]}的滿血量`} value={m.hp || null} onChange={(n) => put(i, { hp: n ?? 0 })} />
              </div>
            ))}
          </div>
        </section>
        {!fresh && <div className="card" role="status">{notes.map((n) => <div key={n}>{n}</div>)}<div>{notes.length ? '其他人不變，套用後可以復原。' : '換職業時，這裡會先說明哪些減傷會留下、哪些會拿掉。'}</div></div>}
        <div className="ends"><button type="button" className="line" onClick={cancel}>取消</button><button className="primary" disabled={!place.trim()}>{fresh ? '開始排' : '套用'}</button></div>
      </form>
    </Sheet>
  );
}
