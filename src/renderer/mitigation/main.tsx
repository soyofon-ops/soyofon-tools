import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { emptyTeam, kindOf, same } from '../../shared/mitigation/file';
import type { Level, LevelKind, MitigationFile, Timeline } from '../../shared/mitigation/types';
import type { JobEdits } from '../../shared/rotation/types';
import type { AppState } from '../../shared/types';
import '@fontsource/oxanium/latin-600.css';
import { Tooltip } from '../rotation/SkillIcon';
import '../ui/ui.css';
import '../ui/tool.css';
import { Board } from './Board';
import { Connect } from './Connect';
import { Edit } from './Edit';
import { Import } from './Import';
import { Home, Records } from './Levels';
import { Shared } from './parts';
import './mitigation.css';

/** `from` is the level somebody came from. */
type Page = { at: 'home' } | { at: 'level'; id: string } | { at: 'timeline'; id: string } | { at: 'edit'; draft: Timeline; fresh: boolean } | { at: 'import' | 'connect'; from: string | null; /** From the settings, only for the key. */ only?: boolean };

let count = 0;
const newId = (kind: 'level' | 'timeline') => `${kind}-${Date.now().toString(36)}-${++count}`;
const placeOf = (from: string | null): Page => (from ? { at: 'level', id: from } : { at: 'home' });

function App() {
  const [file, setFile] = useState<MitigationFile | null>(null);
  const [look, setLook] = useState<{ pictures: Record<string, Record<string, string>>; edits: Record<string, JobEdits> }>({ pictures: {}, edits: {} });
  const [app, setApp] = useState<AppState | null>(null);
  const [page, setPage] = useState<Page>({ at: 'home' });
  const past = useRef(new Map<string, { back: Timeline[]; tag: string; at: number }>());

  useEffect(() => {
    const load = () => window.api.mitigation.load().then((r) => { setLook({ pictures: r.pictures, edits: r.edits }); return r.file; });
    const off = [window.api.onState(setApp), window.api.mitigation.onPage((p) => setPage(p === 'connect' ? { at: 'connect', from: null, only: true } : { at: 'home' }))];
    void window.api.getState().then(setApp);
    void load().then(setFile);
    // the pictures and skills may have been changed in the planner meanwhile
    const again = () => void load();
    window.addEventListener('focus', again);
    return () => { off.forEach((f) => f()); window.removeEventListener('focus', again); };
  }, []);

  const first = useRef(true);
  useEffect(() => {
    if (!file) return;
    if (first.current) { first.current = false; return; }
    window.api.mitigation.save(file);
  }, [file]);
  const apply = useCallback((fn: (f: MitigationFile) => MitigationFile) => setFile((f) => (f ? fn(f) : f)), []);
  if (!file || !app) return null;

  const put = (t: Timeline) => apply((f) => ({ ...f, timelines: f.timelines.map((x) => (x.id === t.id ? t : x)) }));
  /** Every change of a timeline goes through here, so every one can be taken back. Typing in one field counts as one. */
  const change = (t: Timeline, next: Timeline, tag = '') => {
    const h = past.current.get(t.id) ?? { back: [], tag: '', at: 0 };
    const now = Date.now();
    if (!tag || tag !== h.tag || now - h.at > 1200) h.back = [...h.back.slice(-199), t];
    past.current.set(t.id, { back: h.back, tag, at: now });
    put({ ...next, changed: now });
  };
  const undo = (t: Timeline) => {
    const h = past.current.get(t.id)!;
    put(h.back.at(-1)!);
    past.current.set(t.id, { back: h.back.slice(0, -1), tag: '', at: 0 });
  };
  const open = (id: string) => { apply((f) => ({ ...f, last: id })); setPage({ at: 'timeline', id }); };
  const levelOf = (id: string) => file.levels.find((l) => l.id === id)!;
  /** The level of that name, made if there is none. */
  const levelNamed = (name: string): Level => file.levels.find((l) => same(l.name, name)) ?? { id: newId('level'), name, kind: kindOf(name), bosses: [] };
  const withLevel = (levels: Level[], l: Level) => (levels.some((x) => x.id === l.id) ? levels.map((x) => (x.id === l.id ? l : x)) : [...levels, l]);
  const add = (t: Timeline, l: Level) => { apply((f) => ({ ...f, levels: withLevel(f.levels, l), timelines: [...f.timelines, t], last: t.id })); setPage({ at: 'timeline', id: t.id }); };
  const copy = (t: Timeline): Timeline => ({ ...structuredClone(t), id: newId('timeline'), name: `${t.name} 2`, from: 'copy', source: t.name, changed: Date.now() });
  const goImport = (from: string | null) => setPage({ at: app.fflogs ? 'import' : 'connect', from });

  const show = () => {
    if (page.at === 'timeline') {
      const t = file.timelines.find((x) => x.id === page.id);
      if (t) return <Board key={t.id} timeline={t} level={levelOf(t.level).name} zoom={file.zoom} setZoom={(zoom) => apply((f) => ({ ...f, zoom }))} change={(patch, tag) => change(t, { ...t, ...patch }, tag)} undo={past.current.get(t.id)?.back.length ? () => undo(t) : null}
        back={() => setPage({ at: 'level', id: t.level })} edit={() => setPage({ at: 'edit', draft: t, fresh: false })} copy={() => add(copy(t), levelOf(t.level))} />;
    }
    if (page.at === 'level') {
      const l = file.levels.find((x) => x.id === page.id);
      const mine = file.timelines.filter((t) => t.level === page.id);
      if (l) return <Records level={l} timelines={mine} back={() => setPage({ at: 'home' })} open={open} goImport={() => goImport(l.id)}
        create={() => setPage({ at: 'edit', fresh: true, draft: { id: newId('timeline'), level: l.id, name: '新的減傷軸', from: 'hand', source: '', changed: Date.now(), length: 60, team: (mine.at(-1) ?? file.timelines.at(-1))?.team ?? emptyTeam(), hits: [], uses: [] } })}
        copy={(t) => apply((f) => ({ ...f, timelines: [...f.timelines, copy(t)] }))} remove={(id) => { past.current.delete(id); apply((f) => ({ ...f, last: f.last === id ? null : f.last, timelines: f.timelines.filter((t) => t.id !== id) })); }}
        rename={(id, name) => apply((f) => ({ ...f, timelines: f.timelines.map((t) => (t.id === id ? { ...t, name } : t)) }))}
        renameLevel={(name) => apply((f) => ({ ...f, levels: f.levels.map((x) => (x.id === l.id ? { ...x, name } : x)) }))}
        removeLevel={() => { apply((f) => ({ ...f, levels: f.levels.filter((x) => x.id !== l.id) })); setPage({ at: 'home' }); }} />;
    }
    if (page.at === 'edit') {
      const { draft, fresh } = page;
      return <Edit timeline={draft} level={levelOf(draft.level).name} levels={file.levels} fresh={fresh} cancel={() => setPage(fresh ? { at: 'level', id: draft.level } : { at: 'timeline', id: draft.id })}
        done={(t, name) => {
          const l = levelNamed(name);
          if (fresh) { add({ ...t, level: l.id }, l); return; }
          apply((f) => ({ ...f, levels: withLevel(f.levels, l) }));
          change(draft, { ...t, level: l.id });
          setPage({ at: 'timeline', id: t.id });
        }} />;
    }
    if (page.at === 'connect') return <Connect change={app.fflogs} done={() => setPage(page.only ? { at: 'home' } : { at: 'import', from: page.from })} leave={() => setPage(placeOf(page.from))} />;
    if (page.at === 'import') return <Import levels={file.levels} start={page.from && levelOf(page.from).name} cancel={() => setPage(placeOf(page.from))} needKey={() => setPage({ at: 'connect', from: page.from })}
      done={(t, name, boss) => {
        const l = levelNamed(name);
        // the next log of this boss goes to the same place
        const others = file.levels.map((x) => ({ ...x, bosses: x.bosses.filter((b) => !same(b, boss)) }));
        apply((f) => ({ ...f, levels: others }));
        add({ ...t, id: newId('timeline'), level: l.id, changed: Date.now() }, { ...l, bosses: [...l.bosses.filter((b) => !same(b, boss)), boss] });
      }} />;
    return <Home file={file} open={(id) => setPage({ at: 'level', id })} goImport={() => goImport(null)} add={(name: string, kind: LevelKind) => { const l: Level = { id: newId('level'), name, kind, bosses: [] }; apply((f) => ({ ...f, levels: [...f.levels, l] })); setPage({ at: 'level', id: l.id }); }} />;
  };
  return <Shared.Provider value={look}>{show()}<Tooltip /></Shared.Provider>;
}

createRoot(document.getElementById('root')!).render(<App />);
