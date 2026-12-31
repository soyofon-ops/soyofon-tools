import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { firstGcd, fitPlan, matchPicture, noEdits, samplePlan, skillsOf } from '../../shared/rotation/file';
import { JOBS } from '../../shared/rotation/jobs';
import type { JobEdits, Plan, RotationFile } from '../../shared/rotation/types';
import type { AppState } from '../../shared/types';
import '@fontsource/oxanium/latin-600.css';
import '../ui/ui.css';
import '../ui/tool.css';
import { Editor } from './Editor';
import { SkillPage } from './SkillPage';
import { Skills, Tooltip } from './SkillIcon';
import './rotation.css';

interface Snap { plan: Plan; sel: number }
interface Past { back: Snap[]; ahead: Snap[]; tag: string; at: number }

async function shrink(file: File): Promise<string | null> {
  try {
    const m = await createImageBitmap(file);
    const n = Math.min(m.width, m.height);
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const x = c.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(m, (m.width - n) / 2, (m.height - n) / 2, n, n, 0, 0, 96, 96);
    return c.toDataURL('image/webp', 0.92);
  } catch { return null; }
}

function App() {
  const [file, setFile] = useState<RotationFile | null>(null);
  const [pictures, setPictures] = useState<Record<string, Record<string, string>>>({});
  const [page, setPage] = useState<'plan' | 'skills'>('plan');
  const [sel, setSel] = useState(0);
  const [app, setApp] = useState<AppState | null>(null);
  const history = useRef(new Map<string, Past>());

  useEffect(() => {
    const off = window.api.rotation.onPage(setPage);
    const offState = window.api.onState(setApp);
    void window.api.getState().then(setApp);
    void window.api.rotation.load().then((r) => { setFile(r.file); setPictures(r.pictures); });
    return () => { off(); offState(); };
  }, []);

  const apply = useCallback((fn: (f: RotationFile) => RotationFile) => setFile((f) => (f ? fn(f) : f)), []);
  const first = useRef(true);
  useEffect(() => {
    if (!file) return;
    if (first.current) { first.current = false; return; }
    window.api.rotation.save(file);
  }, [file]);

  const job = JOBS[file?.job ?? 'whitemage']!;
  const edits = file?.edits[job.id];
  const skills = useMemo(() => skillsOf(job, edits), [job, edits]);
  const mine = pictures[job.id];
  const shared = useMemo(() => ({ skills, pictures: mine ?? {} }), [skills, mine]);
  if (!file) return null;

  const plan = file.plans.find((p) => p.id === file.current[job.id])!;
  const selected = Math.min(sel, plan.steps.length - 1);
  const past = (): Past => { let p = history.current.get(plan.id); if (!p) history.current.set(plan.id, (p = { back: [], ahead: [], tag: '', at: 0 })); return p; };
  const put = (next: Plan) => apply((f) => ({ ...f, plans: f.plans.map((p) => (p.id === next.id ? next : p)) }));

  /** Every edit of a plan goes through here, so every one can be taken back. Typing in one field counts as one edit. */
  const change = (patch: Partial<Plan>, at = selected, tag = '') => {
    const h = past();
    const now = Date.now();
    if (!tag || tag !== h.tag || now - h.at > 1200) h.back = [...h.back.slice(-199), { plan, sel: selected }];
    h.ahead = [];
    h.tag = tag;
    h.at = now;
    put({ ...plan, ...patch });
    setSel(at);
  };
  const travel = (from: 'back' | 'ahead', to: 'back' | 'ahead') => {
    const h = past();
    const s = h[from].at(-1);
    if (!s) return;
    h[from] = h[from].slice(0, -1);
    h[to] = [...h[to], { plan, sel: selected }];
    h.tag = '';
    put(fitPlan(s.plan, skills));
    setSel(s.sel);
  };

  const openPlan = (id: string) => { apply((f) => ({ ...f, current: { ...f.current, [job.id]: id } })); setSel(0); };
  const addPlan = (p: Plan) => { apply((f) => ({ ...f, plans: [...f.plans, p], current: { ...f.current, [job.id]: p.id } })); setSel(0); };
  const newId = () => `${job.id}-${Date.now().toString(36)}`;
  const removePlan = (id: string) => {
    history.current.delete(id);
    apply((f) => {
      const plans = f.plans.filter((p) => p.id !== id);
      const next = plans.find((p) => p.job === job.id);
      return next ? { ...f, plans, current: { ...f.current, [job.id]: f.current[job.id] === id ? next.id : f.current[job.id]! } } : f;
    });
    setSel(0);
  };

  const takePictures = async (files: File[], only?: string) => {
    let hit = 0;
    const lost = { name: [] as string[], read: [] as string[] };
    const next: Record<string, string> = {};
    for (const f of files) {
      const id = only ?? matchPicture(f.name, skills);
      const data = id ? await shrink(f) : null;
      if (id && data && (await window.api.rotation.savePicture(job.id, id, data))) { next[id] = data; hit++; } else lost[id ? 'read' : 'name'].push(f.name);
    }
    setPictures((p) => ({ ...p, [job.id]: { ...p[job.id], ...next } }));
    const some = (x: string[]) => `${x.slice(0, 3).join('、')}${x.length > 3 ? ` 等 ${x.length} 張` : ''}`;
    return [
      hit || !files.length ? `已換上 ${hit} 張圖示` : '',
      lost.name.length ? `${some(lost.name)} 對不到${job.name}的技能，檔名要用技能名稱，繁體、簡體、英文都可以` : '',
      lost.read.length ? `${some(lost.read)} 讀不了或存不進去` : '',
    ].filter(Boolean).join('。');
  };

  return (
    <Skills.Provider value={shared}>
      {page === 'plan' ? (
        <Editor job={job} skills={skills} plan={plan} plans={file.plans.filter((p) => p.job === job.id)} view={file.view} sel={selected}
          onSelect={setSel} change={change} undo={past().back.length ? () => travel('back', 'ahead') : null} redo={past().ahead.length ? () => travel('ahead', 'back') : null}
          floating={{ offered: app?.trackOffered ?? false, on: app?.track.visible ?? false, set: (visible) => window.api.send({ type: 'track.set', patch: { visible } }) }}
          setView={(v) => apply((f) => ({ ...f, view: { ...f.view, ...v } }))} openJobs={() => setPage('skills')} takePictures={takePictures}
          openPlan={openPlan} removePlan={removePlan}
          newPlan={() => addPlan({ id: newId(), job: job.id, name: '新的軸', gcd: plan.gcd, steps: [{ g: firstGcd(skills), o: [] }], loop: [0, 0], hits: [] })}
          copyPlan={() => addPlan({ ...structuredClone(plan), id: newId(), name: `${plan.name} 2` })}
          addSample={() => addPlan(samplePlan(job, newId()))} />
      ) : (
        <SkillPage file={file} job={job} skills={skills} edits={edits ?? noEdits()} pictures={mine ?? {}} takePictures={takePictures}
          clearPictures={() => { void window.api.rotation.clearPictures(job.id); setPictures((p) => ({ ...p, [job.id]: {} })); }}
          pickJob={(id) => { apply((f) => ({ ...f, job: id })); setSel(0); }}
          setEdits={(e: JobEdits) => apply((f) => ({ ...f, edits: { ...f.edits, [job.id]: e } }))}
          start={() => setPage('plan')} />
      )}
      <Tooltip />
    </Skills.Provider>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
