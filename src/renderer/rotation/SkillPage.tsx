import { useState } from 'react';
import { JOBS, ROLES } from '../../shared/rotation/jobs';
import type { JobData, JobEdits, RotationFile, Skill, SkillEdit, SkillSet } from '../../shared/rotation/types';
import { Icon } from '../ui/Icon';
import { Segments } from '../ui/controls';
import { condition } from './describe';
import { SkillIcon } from './SkillIcon';
import { FileButton } from './FileButton';

type Field = 'cast' | 'recast' | 'cool' | 'lasts' | 'lock';

/** A number that is taken when the field is left or Enter is pressed. An empty field means "none". */
function NumberCell({ label, value, empty, onChange }: { label: string; value: number | undefined; empty?: string; onChange: (n: number | undefined) => void }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => {
    if (text === null) return;
    const n = Number(text);
    onChange(text.trim() === '' ? undefined : Number.isFinite(n) ? Math.max(0, n) : value);
    setText(null);
  };
  return <input className="cell num" aria-label={label} inputMode="decimal" placeholder={empty ?? ''} value={text ?? (value === undefined ? '' : String(value))} onChange={(e) => setText(e.target.value.replace(/[^0-9.]/g, '').slice(0, 6))} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(null); }} />;
}

export function SkillPage({ file, job, skills, edits, pictures, takePictures, clearPictures, pickJob, setEdits, start }: {
  file: RotationFile; job: JobData; skills: SkillSet; edits: JobEdits; pictures: Record<string, string>;
  takePictures: (files: File[], only?: string) => Promise<string>; clearPictures: () => void; pickJob: (id: string) => void; setEdits: (e: JobEdits) => void; start: () => void;
}) {
  const [kind, setKind] = useState<Skill['kind']>('ability');
  const [note, setNote] = useState('');
  const [later, setLater] = useState<string | null>(null);
  const changed = Object.keys(edits.changed).length;
  const columns: [Field, string][] = kind === 'ability' ? [['recast', '冷卻秒數'], ['lasts', '持續秒數'], ['lock', '硬直秒數']] : [['cast', '詠唱秒數'], ['recast', '冷卻秒數'], ['lasts', '持續秒數']];

  const set = (id: string, patch: SkillEdit) => {
    const own = edits.own[id];
    if (own) { setEdits({ ...edits, own: { ...edits.own, [id]: { ...own, ...patch, mark: patch.name ? [...patch.name][0]! : own.mark } } }); return; }
    // only what differs from the built-in data is kept, so later updates still reach the rest
    const merged = { ...edits.changed[id], ...patch } as Record<string, unknown>;
    const base = job.skills[id] as unknown as Record<string, unknown>;
    for (const k of Object.keys(merged)) if (merged[k] === undefined || merged[k] === base[k]) delete merged[k];
    const { [id]: _, ...rest } = edits.changed;
    setEdits({ ...edits, changed: Object.keys(merged).length ? { ...rest, [id]: merged as SkillEdit } : rest });
  };
  const remove = (id: string) => {
    const users = file.plans.filter((p) => p.job === job.id && p.steps.some((s) => s.g === id || s.o.includes(id)));
    if (users.length) { setNote(`「${edits.own[id]!.name}」還排在「${users.map((p) => p.name).join('」「')}」裡，先從軸上拿掉才能刪除`); return; }
    const { [id]: _, ...own } = edits.own;
    setEdits({ ...edits, own });
  };
  const add = () => {
    const id = `own-${Date.now().toString(36)}`;
    const s: Skill = kind === 'gcd' ? { name: '新技能', mark: '新', kind, tone: 'third' } : { name: '新技能', mark: '新', kind, recast: 60 };
    setEdits({ ...edits, own: { [id]: s, ...edits.own } });
  };
  const rows = [...Object.keys(edits.own), ...Object.keys(job.skills)].filter((id) => skills[id]!.kind === kind);

  return (
    <div className="skills">
      <nav aria-label="選職業">
        <h1>選職業</h1>
        {ROLES.map((r) => (
          <div key={r.role}><h2>{r.role}</h2><div className="jobs">
            {r.jobs.map((j) => { const has = !!JOBS[j.id]; const on = later ? later === j.name : j.id === job.id; return <button key={j.id} aria-pressed={on} className={has ? '' : 'later'} onClick={() => { setNote(''); if (has) { setLater(null); pickJob(j.id); } else setLater(j.name); }}>{j.name}</button>; })}
          </div></div>
        ))}
      </nav>
      <main>
        {later ? <><header><h2>{later}</h2></header><p className="soon">{later}是限定職業，會用的魔法因人而異，這裡不提供。<br />其他戰鬥職業都有。</p></> : <>
          <header><h2>{job.name}</h2><p>100 級，{job.source}{changed ? `，自己改過 ${changed} 個` : ''}</p><button className="primary" onClick={start}>開始排軸</button></header>
          <div className="bar">
            <Segments label="技能類型" value={kind} options={[{ id: 'ability', name: '能力技' }, { id: 'gcd', name: job.gcdWord }]} onChange={(k) => { setKind(k); setNote(''); }} />
            <span className="grow" />
            {changed > 0 && <button className="line" onClick={() => setEdits({ ...edits, changed: {} })}><Icon name="undo" size={18} />數值全部還原</button>}
            {Object.keys(pictures).length > 0 && <button className="line" onClick={clearPictures}>清掉圖示</button>}
            <button className="line" onClick={add}><Icon name="plus" size={18} />新增技能</button>
            <FileButton label="匯入圖示" multiple onFiles={(f) => { void takePictures(f).then(setNote); }} />
          </div>
          <div className="table" role="table" aria-label={`${job.name}的技能`}>
            <div className="tr head" role="row"><div role="columnheader">圖示</div><div role="columnheader">名稱</div>{columns.map(([k, n]) => <div key={k} role="columnheader" className="right">{n}</div>)}<div role="columnheader">使用條件</div><div /></div>
            {rows.map((id) => {
              const s = skills[id]!;
              const own = id in edits.own;
              return (
                <div key={id} className="tr" role="row">
                  <div role="cell"><FileButton picture label={`換${s.name}的圖示`} onFiles={(f) => { void takePictures(f.slice(0, 1), id).then(setNote); }}><SkillIcon id={id} /></FileButton></div>
                  <div role="cell"><input className="cell" aria-label="名稱" value={s.name} maxLength={12} onChange={(e) => set(id, { name: e.target.value })} onBlur={(e) => { if (!e.target.value.trim()) set(id, { name: job.skills[id]?.name ?? '新技能' }); }} /></div>
                  {columns.map(([c, n]) => { const k = c === 'recast' && job.skills[id]?.cool ? 'cool' : c; return <div key={k} role="cell"><NumberCell label={`${s.name}的${n}`} value={k === 'lock' ? (s.lock ?? 0.7) : s[k]} empty={k === 'recast' && kind === 'gcd' ? (s.span ? String(s.span) : 'GCD') : k === 'cast' ? '瞬發' : ''} onChange={(v) => set(id, { [k]: v })} /></div>; })}
                  <div role="cell" className="cond">{condition(s, skills, job)}</div>
                  <div role="cell">{own ? <button className="small" aria-label={`刪除${s.name}`} data-tip="刪除這個技能" onClick={() => remove(id)}><Icon name="trash" size={18} /></button>
                    : edits.changed[id] && <button className="small" aria-label={`還原${s.name}`} data-tip="還原成內建的數值" onClick={() => { const { [id]: _, ...rest } = edits.changed; setEdits({ ...edits, changed: rest }); }}><Icon name="undo" size={18} /></button>}</div>
                </div>
              );
            })}
          </div>
          <p className="foot" role="status">{note || (kind === 'ability' ? '硬直是按下後不能動作的時間，延遲高就調大一點，插技提醒會跟著變。匯入圖示時，檔名用技能名稱（繁體、簡體、英文都行）就會自動對上，也可以按圖示一個一個換。' : '冷卻空著就跟著排軸器輸入的 GCD 走，自己填秒數就會固定。詠唱秒數填 GCD 2.50 秒時的數值，會跟著 GCD 一起縮短。')}</p>
        </>}
      </main>
    </div>
  );
}
