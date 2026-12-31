import { useEffect, useRef, useState } from 'react';
import { clock, readClock, SLOTS } from '../../shared/mitigation/calc';
import type { Hit, HitKind, Timeline } from '../../shared/mitigation/types';
import { Segments } from '../ui/controls';
import { Amount, jobName } from './parts';

const asText = (t: number) => { const rest = Math.round((t % 1) * 10); return rest ? `${clock(t)}.${rest}` : clock(t); };

/** One attack of the boss, new or changed. */
export function HitSheet({ timeline, hit, close, save, remove }: { timeline: Timeline; hit: Hit; close: () => void; save: (h: Hit) => void; /** Null for a new one. */ remove: (() => void) | null }) {
  const box = useRef<HTMLDialogElement>(null);
  const [h, setH] = useState(hit);
  const [time, setTime] = useState(asText(hit.t));
  useEffect(() => { box.current!.showModal(); }, []);
  const t = readClock(time);
  const none = h.taken.every((n) => n === null);
  const kind = (k: HitKind) => setH({ ...h, kind: k, taken: h.taken.map((n, i) => (k === 'aoe' || i < 2 ? n ?? h.damage ?? 0 : null)) });
  return (
    <dialog ref={box} aria-label={remove ? '編輯這一招' : '新增王的招式'} onClose={close}>
      <form onSubmit={(e) => { e.preventDefault(); if (t !== null && !none) save({ ...h, t, name: h.name.trim() || '招式' }); }}>
        <h1>{remove ? '編輯這一招' : '新增王的招式'}</h1>
        <div className="two">
          <label className="field">名稱<input autoFocus maxLength={40} value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} /></label>
          <label className="field">時間（分:秒）<input className="num" value={time} aria-invalid={t === null} onChange={(e) => setTime(e.target.value)} /></label>
        </div>
        <div className="two">
          <div className="field">打誰<Segments label="打誰" value={h.kind} options={[{ id: 'aoe', name: '全隊' }, { id: 'tank', name: '坦克' }]} onChange={kind} /></div>
          <div className="field">傷害<Amount label="傷害" value={h.damage} onChange={(n) => setH({ ...h, damage: n, taken: h.taken.map((x) => (x === null ? null : n ?? 0)) })} /></div>
        </div>
        <fieldset><legend>誰會被打到</legend>
          {h.taken.map((n, i) => <label key={i}><input type="checkbox" checked={n !== null} onChange={() => setH({ ...h, taken: h.taken.map((x, k) => (k !== i ? x : x === null ? h.damage ?? 0 : null)) })} />{timeline.team[i]!.job ? jobName(timeline.team[i]!.job) : SLOTS[i]}</label>)}
        </fieldset>
        {t === null && <p className="bad" role="alert">時間要寫成 1:23，或只寫秒數。</p>}
        {none && <p className="bad" role="alert">至少要有一個人被打到。</p>}
        <div className="ends">{remove && <button type="button" className="line danger" onClick={remove}>刪除這一招</button>}<span className="grow" /><button type="button" className="line" onClick={close}>取消</button><button className="primary" disabled={t === null || none}>{remove ? '儲存' : '新增'}</button></div>
      </form>
    </dialog>
  );
}
