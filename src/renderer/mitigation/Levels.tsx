import { useState } from 'react';
import { clock } from '../../shared/mitigation/calc';
import { kindOf, KINDS, same } from '../../shared/mitigation/file';
import type { Level, LevelKind, MitigationFile, Timeline } from '../../shared/mitigation/types';
import { Icon } from '../ui/Icon';
import { Segments } from '../ui/controls';
import { Back, teamText } from './parts';

export function Home({ file, open, add, goImport }: { file: MitigationFile; open: (level: string) => void; add: (name: string, kind: LevelKind) => void; goImport: () => void }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<LevelKind | null>(null);
  const kind = picked ?? kindOf(name);
  const taken = file.levels.some((l) => same(l.name, name));
  return (
    <div className="page">
      <header className="top"><h1>減傷軸</h1><span className="grow" /><button className="line" aria-expanded={adding} onClick={() => setAdding(!adding)}>新增關卡</button><button className="primary" onClick={goImport}>匯入 FFLogs 網址</button></header>
      <main className="list">
        {adding && (
          <form className="newlevel" onSubmit={(e) => { e.preventDefault(); if (name.trim() && !taken) add(name.trim(), kind); }}>
            <label>關卡名稱<input autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <Segments label="放在哪一類" value={kind} options={KINDS} onChange={setPicked} />
            <button className="primary" disabled={!name.trim() || taken}>新增</button>
            {taken && <span className="bad" role="alert">已經有這個關卡了</span>}
          </form>
        )}
        <p className="ask">要看哪個關卡？</p>
        {KINDS.map(({ id, name: title }) => {
          const mine = file.levels.filter((l) => l.kind === id);
          return mine.length > 0 && (
            <section key={id}><h2>{title}</h2><div className="tiles">
              {mine.map((l) => <button key={l.id} onClick={() => open(l.id)}><b>{l.name}</b><span>{file.timelines.filter((t) => t.level === l.id).length} 份</span></button>)}
            </div></section>
          );
        })}
      </main>
    </div>
  );
}

function day(at: number): string {
  const d = new Date(at);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? '今天' : days === 1 ? '昨天' : `${d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}/`}${d.getMonth() + 1}/${d.getDate()}`;
}
const origin = (t: Timeline) => (t.from === 'log' ? '匯入自 FFLogs' : t.from === 'copy' ? `從${t.source || '另一份'}複製` : '手排');

export function Records({ level, timelines, back, open, create, copy, remove, rename, renameLevel, removeLevel, goImport }: {
  level: Level; timelines: Timeline[]; back: () => void; open: (id: string) => void; create: () => void; copy: (t: Timeline) => void; remove: (id: string) => void;
  rename: (id: string, name: string) => void; renameLevel: (name: string) => void; removeLevel: () => void; goImport: () => void;
}) {
  const [busy, setBusy] = useState<{ id: string; what: 'name' | 'remove' } | null>(null);
  return (
    <div className="page">
      <header className="top"><Back to="關卡" onClick={back} /><input className="title strong" aria-label="關卡名稱" maxLength={40} value={level.name} onChange={(e) => renameLevel(e.target.value)} /><span className="grow" />
        {!timelines.length && <button className="line" onClick={removeLevel}>刪除關卡</button>}
        <button className="line" onClick={create}>新增空白減傷軸</button><button className="primary" onClick={goImport}>匯入 FFLogs 網址</button></header>
      <main className="list">
        <p className="ask">{timelines.length ? '要打開哪一份？' : '這個關卡還沒有減傷軸'}</p>
        {!timelines.length && <p className="hint">可以貼 FFLogs 網址匯入一場，或從空白開始自己排。</p>}
        <ul className="records">
          {timelines.toSorted((a, b) => b.changed - a.changed).map((t) => (
            <li key={t.id}>
              {busy?.id === t.id && busy.what === 'name' ? (
                <input className="title grow" autoFocus aria-label="新的名稱" maxLength={40} value={t.name} onChange={(e) => rename(t.id, e.target.value)} onBlur={() => setBusy(null)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setBusy(null); }} />
              ) : (
                <button className="open" onClick={() => open(t.id)}><span className="grow"><b>{t.name}</b><small>{teamText(t.team)}</small></span><span className="origin">{origin(t)}</span><span className="num long">{clock(t.length)}</span><span className="day">{day(t.changed)}</span></button>
              )}
              {busy?.id === t.id && busy.what === 'remove' ? (
                <span className="sure" role="alert">刪掉就救不回來<button className="line" onClick={() => setBusy(null)}>留著</button><button className="line danger" onClick={() => { setBusy(null); remove(t.id); }}>刪除</button></span>
              ) : (
                <span className="acts"><button className="icon" aria-label={`改名：${t.name}`} data-tip="改名" onClick={() => setBusy({ id: t.id, what: 'name' })}><Icon name="pen" size={18} /></button><button className="icon" aria-label={`複製：${t.name}`} data-tip="複製" onClick={() => copy(t)}><Icon name="copy" size={18} /></button><button className="icon" aria-label={`刪除：${t.name}`} data-tip="刪除" onClick={() => setBusy({ id: t.id, what: 'remove' })}><Icon name="trash" size={18} /></button></span>
              )}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
