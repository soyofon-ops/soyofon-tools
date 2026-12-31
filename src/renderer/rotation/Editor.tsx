import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer, type ReactNode } from 'react';
import { MAC } from '../../shared/keys';
import { calculate, clock, CLOSE, copySteps, LOCK, pushLater, RAID, type Problem, type Row } from '../../shared/rotation/engine';
import { MAX_GCD, MIN_GCD, MOST_ABILITIES } from '../../shared/rotation/file';
import { groupAt, groupsOf, withLead } from '../../shared/rotation/groups';
import type { Gauge, Hit, HitKind, JobData, Plan, RotationFile, SkillSet } from '../../shared/rotation/types';
import { Icon } from '../ui/Icon';
import { Segments } from '../ui/controls';
import { describe } from './describe';
import { FileButton } from './FileButton';
import { SkillIcon } from './SkillIcon';

const GUTTER = 76;
const LANE = 26;
/** A gauge with more steps than this is written as a number. */
const MOST_DOTS = 6;
const ROW_DOTS = 12;
const TONE = { main: '#14606b', second: '#0c7a68', third: '#5f7420' };
const HITS: { id: HitKind; name: string }[] = [{ id: 'aoe', name: '全體攻擊' }, { id: 'tank', name: '死刑' }, { id: 'away', name: '打不到王' }];

type Drag = { id: string; from?: number; j?: number } | { hit: number; t0: number };
type Change = (patch: Partial<Plan>, at?: number, tag?: string) => void;

interface Props {
  job: JobData; skills: SkillSet; plan: Plan; plans: Plan[]; view: RotationFile['view']; sel: number;
  onSelect: (i: number) => void; change: Change; undo: (() => void) | null; redo: (() => void) | null;
  floating: { offered: boolean; on: boolean; set: (on: boolean) => void };
  setView: (v: Partial<RotationFile['view']>) => void; openJobs: () => void; takePictures: (f: File[]) => Promise<string>;
  openPlan: (id: string) => void; removePlan: (id: string) => void; newPlan: () => void; copyPlan: () => void; addSample: () => void;
}

export function Editor(p: Props) {
  const { job, skills, plan, view, sel, change } = p;
  const { steps, gcd, hits } = plan;
  const pps = view.zoom;
  const [note, setNote] = useState('');
  const [hitSel, setHitSel] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ id: string; at: number; from?: number } | null>(null);
  const [hitMove, setHitMove] = useState<{ i: number; t: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const held = useRef<{ d: Drag; x: number; y: number; live: boolean } | null>(null);
  const skip = useRef(false);

  const r = useMemo(() => calculate(steps, gcd, skills, job), [steps, gcd, skills, job]);
  const { rows, problems } = r;
  const groups = useMemo(() => groupsOf(steps, skills), [steps, skills]);
  const hard = problems.filter((x) => !x.hint);
  const width = Math.round(r.total * pps + 60);
  const row = rows[sel]!;
  const hit = hitSel === null ? undefined : hits[hitSel];
  const raids = useMemo(() => { const out: { t: number; d: number }[] = []; for (let t = RAID.first; t < r.total; t += RAID.every) out.push({ t, d: Math.min(RAID.lasts, r.total - t) }); return out; }, [r.total]);

  // ---- editing
  const select = (i: number) => { setHitSel(null); p.onSelect(i); };
  const edit = (next: typeof steps, at: number, loop: [number, number] = plan.loop) => { setNote(''); setHitSel(null); const last = next.length - 1; change({ steps: next, loop: [Math.min(loop[0], last), Math.min(loop[1], last)] }, Math.min(at, last)); };
  const loopBy = (move: (x: number) => number): [number, number] => [move(plan.loop[0]), move(plan.loop[1])];
  /** A 忍術 stays in one piece: nothing but another 印 goes in between. */
  const after = (id: string) => (skills[id]!.part ? sel : groupAt(groups, sel)[1]) + 1;
  const between = (id: string, at: number) => { if (skills[id]!.part) return at; const [a, b] = groupAt(groups, at); return at === a ? a : at - a < (b - a + 1) / 2 ? a : b + 1; };
  const addGcd = (id: string, at = after(id)) => { const q = copySteps(steps); const all = withLead(q.slice(0, at), id, skills); q.splice(at, 0, ...all.map((g) => ({ g, o: [] }))); edit(q, at + all.length - 1, loopBy((x) => (x >= at ? x + all.length : x))); };
  /** An ability the chosen GCD is waiting for goes before it, any other one after it. */
  const place = (id: string): number => { const [a, b] = groupAt(groups, sel); return a && steps[a - 1]!.o.length < MOST_ABILITIES && problems.some((x) => x.i >= a && x.i <= b && !x.hint && x.j === undefined && x.by === id) ? a - 1 : b; };
  const addAbility = (id: string, into?: number) => {
    const at = into === undefined ? place(id) : groupAt(groups, into)[1];
    const q = copySteps(steps);
    if (!q[at] || q[at]!.o.length >= MOST_ABILITIES) return;
    q[at]!.o.push(id);
    const ahead = into === undefined && at < groupAt(groups, sel)[0];
    edit(q, ahead ? sel : at);
    if (ahead) setNote(`${skills[id]!.name}放在這一招前面，才用得到`);
  };
  /** What moves or goes together with a GCD: a 忍術 takes its 印 along, a 印 only itself. */
  const whole = (i: number): [number, number] => (skills[steps[i]!.g]!.part ? [i, i] : [groupAt(groups, i)[0], i]);
  const [first, final] = whole(Math.min(sel, steps.length - 1));
  const removeGcd = () => { const n = final - first + 1; if (steps.length <= n) return; const q = copySteps(steps); q.splice(first, n); edit(q, first, loopBy((x) => (x > final ? x - n : Math.min(x, first)))); };
  /** Puts it before the GCD that is number `to` now. */
  const moveGcd = (from: number, to: number) => { const [a, b] = whole(from); if (to < 0 || to > steps.length || (to >= a && to <= b + 1)) return; const q = copySteps(steps); const n = b - a + 1; const taken = q.splice(a, n); const at = to > a ? to - n : to; q.splice(at, 0, ...taken); edit(q, at + n - 1); };
  const stepBack = () => { if (first) moveGcd(sel, skills[steps[sel]!.g]!.part ? first - 1 : groupAt(groups, first - 1)[0]); };
  const stepOn = () => { if (final < steps.length - 1) moveGcd(sel, skills[steps[sel]!.g]!.part ? final + 2 : groupAt(groups, final + 1)[1] + 1); };
  const setHits = (next: Hit[], tag = '') => { setNote(''); change({ hits: next }, sel, tag); };
  const removeHit = (i: number) => { setHits(hits.filter((_, k) => k !== i)); setHitSel(null); };
  const undo = p.undo && (() => { setNote(''); setHitSel(null); p.undo!(); });
  const redo = p.redo && (() => { setNote(''); setHitSel(null); p.redo!(); });
  const setGcd = (n: number) => { setNote(''); change({ gcd: Math.min(MAX_GCD, Math.max(MIN_GCD, Math.round(n * 100) / 100)) }, sel, 'gcd'); };

  const see = useCallback((t: number) => {
    const el = scroller.current;
    if (!el) return;
    const x = t * pps;
    const room = el.clientWidth - GUTTER;
    if (x < el.scrollLeft + 40 || x > el.scrollLeft + room - 160) el.scrollLeft = x - 200;
  }, [pps]);
  // keep the chosen GCD in sight when it changes by keyboard, button or undo
  const shown = useRef(-1);
  useLayoutEffect(() => { if (shown.current !== sel) { shown.current = sel; if (rows[sel]) see(rows[sel]!.t); } }, [sel, rows, see]);
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = 0; setNote(''); setHitSel(null); shown.current = 0; }, [plan.id]);

  // ---- dragging: a skill from the list, a GCD, an ability on the timeline, or a boss attack
  const timeAt = (e: PointerEvent) => { const b = scroller.current!.getBoundingClientRect(); return (e.clientX - b.left - GUTTER + scroller.current!.scrollLeft) / pps; };
  const spot = (id: string, e: PointerEvent): number => {
    const b = scroller.current!.getBoundingClientRect();
    if (e.clientY < b.top || e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right) return -1;
    const t = timeAt(e);
    if (skills[id]!.kind === 'gcd') { const i = rows.findIndex((x) => t < (x.t + x.end) / 2); return i < 0 ? rows.length : between(id, i); }
    const i = rows.findIndex((x) => t < x.end);
    return i < 0 ? rows.length - 1 : groupAt(groups, i)[1];
  };
  const grab = (e: RPointer, d: Drag) => { if (e.button) return; if (e.pointerType === 'touch' && !('id' in d && d.from === undefined)) return; skip.current = false; held.current = { d, x: e.clientX, y: e.clientY, live: false }; };
  const move = (e: PointerEvent) => {
    const h = held.current;
    if (!h) return;
    if (!h.live && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 6) return;
    h.live = true;
    if ('hit' in h.d) { setHitMove({ i: h.d.hit, t: Math.max(0, Math.round((h.d.t0 + (e.clientX - h.x) / pps) * 2) / 2) }); return; }
    const g = ghost.current!;
    g.style.display = 'block';
    g.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 8}px)`;
    const at = spot(h.d.id, e);
    const { id, from } = h.d;
    setDrag((o) => (o && o.at === at && o.id === id ? o : { id, at, from }));
  };
  const drop = (e: PointerEvent) => {
    const h = held.current;
    held.current = null;
    if (!h?.live) return;
    skip.current = true;
    setTimeout(() => { skip.current = false; }, 0);
    ghost.current!.style.display = 'none';
    setDrag(null);
    setHitMove(null);
    if (e.type === 'pointercancel') return;
    if ('hit' in h.d) { const { hit: i } = h.d; const t = hitMove?.t; if (t !== undefined) { setHits(hits.map((x, k) => (k === i ? { ...x, t } : x))); setHitSel(i); } return; }
    const { id, from, j } = h.d;
    const at = spot(id, e);
    if (at < 0) return;
    if (skills[id]!.kind === 'gcd') { if (from === undefined) addGcd(id, at); else moveGcd(from, at); return; }
    if (from === undefined) { addAbility(id, at); return; }
    if (at !== from && steps[at]!.o.length >= MOST_ABILITIES) { setNote(`第 ${at + 1} 個 GCD 已經有 ${MOST_ABILITIES} 個能力技，放不下了`); return; }
    const q = copySteps(steps);
    q[from]!.o.splice(j!, 1);
    q[at]!.o.push(id);
    edit(q, at);
  };
  const key = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo?.(); else undo?.(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo?.(); }
    else if (e.key === 'Delete') { if (hitSel !== null) removeHit(hitSel); else removeGcd(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (e.target instanceof HTMLInputElement) return; e.preventDefault(); select(Math.min(rows.length - 1, Math.max(0, sel + (e.key === 'ArrowLeft' ? -1 : 1)))); }
  };
  const live = useRef({ move, drop, key });
  live.current = { move, drop, key };
  useEffect(() => {
    const m = (e: PointerEvent) => live.current.move(e);
    const d = (e: PointerEvent) => live.current.drop(e);
    const k = (e: KeyboardEvent) => live.current.key(e);
    window.addEventListener('pointermove', m); window.addEventListener('pointerup', d); window.addEventListener('pointercancel', d); window.addEventListener('keydown', k);
    return () => { window.removeEventListener('pointermove', m); window.removeEventListener('pointerup', d); window.removeEventListener('pointercancel', d); window.removeEventListener('keydown', k); };
  }, []);
  const tap = (fn: () => void) => () => { if (!skip.current) fn(); };

  // ---- what is drawn
  const wrong = useMemo(() => { const m = new Map<number, 'bad' | 'hint'>(); for (const x of problems) if (x.j === undefined && (m.get(x.i) !== 'bad')) m.set(x.i, x.hint ? 'hint' : 'bad'); return m; }, [problems]);
  const gauges = Object.entries(job.gauges ?? {}).filter(([, g]) => !g.hidden);
  const large = gauges.filter(([, g]) => g.max > MOST_DOTS);
  // as many gauges in one row as there is room for in a GCD
  const dots: [string, Gauge][][] = [];
  for (const x of gauges) if (x[1].max <= MOST_DOTS) { const row = dots.at(-1); if (row && row.reduce((n, [, g]) => n + g.max + 1, x[1].max) <= ROW_DOTS) row.push(x); else dots.push([x]); }
  // all 印 share one cooldown, and only the first of them starts it
  const uses = useMemo(() => {
    const out = { ...r.uses };
    const parts = Object.keys(skills).filter((id) => skills[id]!.part);
    for (const id of parts) delete out[id];
    const shared = parts.flatMap((id) => r.uses[id] ?? []).filter((u) => u.end > u.t).sort((a, b) => a.t - b.t);
    if (shared.length) out[parts.find((id) => !skills[id]!.pool)!] = shared;
    return out;
  }, [r, skills]);
  const lanes = useMemo(() => Object.keys(skills).filter((id) => (uses[id]?.length ?? 0) > 0 && (skills[id]!.kind === 'gcd' ? !!skills[id]!.lasts || !!skills[id]!.cool : (skills[id]!.recast ?? 0) >= 5 || !!skills[id]!.lasts)).sort((a, b) => Number(skills[a]!.kind === 'gcd') - Number(skills[b]!.kind === 'gcd') || Number(!!skills[b]!.buff) - Number(!!skills[a]!.buff)), [uses, skills]);
  const palette = useMemo(() => {
    // a GCD goes in after the chosen one, an ability into it
    return Object.keys(skills).map((id) => {
      const gcdSkill = skills[id]!.kind === 'gcd';
      const q = copySteps(steps.slice(0, gcdSkill ? after(id) : place(id) + 1));
      const all = gcdSkill ? withLead(q, id, skills) : [];
      if (gcdSkill) q.push(...all.map((g) => ({ g, o: [] }))); else q.at(-1)!.o.push(id);
      const i = q.length - 1;
      const found = calculate(q, gcd, skills, job).problems;
      const b = found.find((x) => x.i > i - all.length && x.i < i && !x.hint) ?? found.find((x) => x.i === i && x.j === (gcdSkill ? undefined : q[i]!.o.length - 1) && x.id === id && !x.hint && x.kind !== 'combo');
      return { id, gcdSkill, wait: b?.wait ?? null, by: b?.by, why: b ? b.text.replace(/@([\w-]+)/g, (_, x: string) => skills[x]?.name ?? x).replace(skills[id]!.name, '').trim() : '', lead: all.slice(0, -1) };
    });
  }, [steps, sel, gcd, skills, job, groups, problems]);

  const offer = (x: (typeof palette)[number]) => {
    const s = skills[x.id]!;
    const { why } = x;
    const along = x.lead.length ? `會連${x.lead.map((id) => skills[id]!.name).join('、')}一起加` : '';
    return (
      <button key={x.id} aria-label={`${s.name}，${why || '可以用'}`} data-tip={`${describe(s, skills, job)}${along ? `\n${along}` : ''}${why ? `\n現在${why}` : ''}`} onPointerDown={(e) => grab(e, { id: x.id })} onClick={tap(() => (x.gcdSkill ? addGcd(x.id) : addAbility(x.id)))}>
        <SkillIcon id={x.id} />{why && <em className={x.wait === null ? 'blocked' : ''}>{x.wait !== null ? (x.wait < 10 ? x.wait.toFixed(1) : Math.ceil(x.wait)) : ''}</em>}{x.by && <u><SkillIcon id={x.by} /></u>}
      </button>
    );
  };

  const here = problems.find((x) => x.i === sel && !x.hint) ?? problems.find((x) => x.i === sel);
  const now = here ?? hard[0] ?? problems[0];
  const nextProblem = () => { const n = problems.find((x) => x.i > sel) ?? problems[0]; if (n) select(n.i); };
  const autofix = () => {
    const q = pushLater(steps, gcd, skills, job);
    const n = (s: typeof steps) => s.reduce((a, x) => a + x.o.length, 0);
    const lost = n(steps) - n(q);
    edit(q, sel);
    setNote(lost ? `已往後挪。軸的長度不夠，有 ${lost} 個能力技排不進去，先拿掉了` : '已往後挪到轉好的時候');
  };
  const canPush = hard.some((x) => x.j !== undefined || (x.kind === 'clip' && steps[x.i]!.o.length > 0));
  const [a, b] = plan.loop;
  const loopTime = rows[b]!.end - rows[a]!.t;
  const addLoop = () => { const q = copySteps(steps); const n = q.length; for (let i = a; i <= b; i++) q.push({ g: q[i]!.g, o: [] }); edit(q, n); };
  const free = Math.floor((row.room + CLOSE) / LOCK);
  const gutter = (label: ReactNode, h: number, extra = '') => <div className={`gut ${extra}`} style={{ height: h }}>{label}</div>;

  return (
    <div className="editor">
      <header className="top">
        <h1>排軸器</h1>
        <button className="job" onClick={p.openJobs}>{job.name}<Icon name="down" size={16} /></button>
        <input className="title" aria-label="這份軸的名稱" value={plan.name} maxLength={40} onChange={(e) => change({ name: e.target.value }, sel, 'name')} />
        <PlanMenu {...p} />
        <span className="grow" />
        <span className="sum">{rows.length} 個 GCD，共 {clock(r.total)}</span>
        <button className="icon" aria-label="復原上一步" data-tip={`復原上一步（${MAC ? '⌘Z' : 'Ctrl+Z'}）`} disabled={!undo} onClick={() => undo?.()}><Icon name="undo" size={18} /></button>
        <button className="icon" aria-label="重做下一步" data-tip={`重做（${MAC ? '⇧⌘Z' : 'Ctrl+Y'}）`} disabled={!redo} onClick={() => redo?.()}><Icon name="redo" size={18} /></button>
        {p.floating.offered && <button className={p.floating.on ? 'line strong' : 'primary'} onClick={() => p.floating.set(!p.floating.on)}>{p.floating.on ? '收起浮動軸' : '浮到遊戲上'}</button>}
      </header>

      <div className="settings">
        <GcdField gcd={gcd} set={setGcd} hint={`秒，循環一輪 ${b - a + 1} 個 GCD，${loopTime.toFixed(2)} 秒`} />
        <span className="grow" />
        <div role="group" aria-label="軸上顯示" className="chips">
          {([['cooldowns', '冷卻與增益'], ['raid', '團輔爆發'], ['boss', '王的招式']] as const).map(([k, n]) => <button key={k} aria-pressed={view[k]} onClick={() => { p.setView({ [k]: !view[k] }); if (k === 'boss') setHitSel(null); }}>{n}</button>)}
        </div>
        <label className="zoom">縮放<input type="range" min="24" max="90" step="2" value={pps} onChange={(e) => p.setView({ zoom: Number(e.target.value) })} /></label>
      </div>

      <div className="timeline" ref={scroller}>
        <div className="inner" style={{ width: GUTTER + width }}>
          {view.raid && raids.map((x) => <div key={x.t} className="raid" style={{ left: GUTTER + x.t * pps, width: x.d * pps }}><span>團輔爆發</span></div>)}
          <div className="lane ruler">{gutter('時間', 46)}<Ruler total={r.total} pps={pps} width={width} /></div>
          {view.boss && (
            <div className="lane">{gutter(<>王<button className="plus" aria-label="在選取的位置加一個招式" data-tip="在選取的 GCD 加一個招式" onClick={() => { setHits([...hits, { t: Math.round(row.t * 2) / 2, d: 4, kind: 'aoe', name: '' }]); setHitSel(hits.length); }}><Icon name="plus" size={16} /></button></>, 40)}
              <div className="track" style={{ width, height: 40 }}>
                {hits.map((h, i) => { const t = hitMove?.i === i ? hitMove.t : h.t; const n = h.name || HITS.find((x) => x.id === h.kind)!.name; return <button key={i} className={`hit ${h.kind}`} aria-pressed={hitSel === i} aria-label={`${n}，${clock(t, 1)}，${h.d} 秒`} data-tip={`${n}\n${clock(t, 1)}，${h.d} 秒\n拖拉可以移動`} style={{ left: t * pps, width: Math.max(14, h.d * pps) }} onPointerDown={(e) => grab(e, { hit: i, t0: h.t })} onClick={tap(() => setHitSel(i))}>{n}</button>; })}
              </div></div>
          )}
          <div className="lane">{gutter('GCD', 72)}
            <div className="track" style={{ width, height: 72 }}>
              <div className="loop" style={{ left: rows[a]!.t * pps + 1, width: loopTime * pps - 3 }} />
              {rows.map((x) => { const s = skills[x.as ?? x.id]!; const w = (x.end - x.clip - x.t) * pps - 3; return (
                <button key={x.i} className={`gcd ${w < 56 ? 'narrow' : ''} ${wrong.get(x.i) ?? ''} ${drag?.from === x.i && skills[drag.id]!.kind === 'gcd' ? 'lifted' : ''}`} aria-pressed={hitSel === null && x.i === sel} aria-label={`第 ${x.i + 1} 個 GCD，${s.name}，${clock(x.t, 2)}`} data-tip={`${describe(s, skills, job)}\n${clock(x.t, 2)}`}
                  style={{ left: x.t * pps + 1, width: w, background: TONE[s.tone ?? 'main'] }} onPointerDown={(e) => grab(e, { id: x.id, from: x.i })} onClick={tap(() => select(x.i))}>
                  {x.cast > 0 && <i className="cast" style={{ width: Math.min(w, x.cast * pps) }} />}
                  <span className="pic" style={w < 56 ? { width: Math.max(8, w - (w < 26 ? 2 : 8)), height: Math.max(8, w - (w < 26 ? 2 : 8)) } : undefined}><SkillIcon id={x.as ?? x.id} /></span>{w > 78 && <b>{x.i + 1}</b>}
                </button>); })}
              {drag && drag.at >= 0 && skills[drag.id]!.kind === 'gcd' && <div className="drop" style={{ left: (rows[drag.at]?.t ?? r.total) * pps - 2, width: 4 }} />}
              {drag && drag.at >= 0 && skills[drag.id]!.kind === 'ability' && <div className="drop soft" style={{ left: rows[drag.at]!.t * pps, width: (rows[drag.at]!.end - rows[drag.at]!.t) * pps }} />}
            </div></div>
          <div className="lane">{gutter('能力技', 46)}
            <div className="track" style={{ width, height: 46 }}>
              {rows.flatMap((x) => x.abilities.map((o) => { const s = skills[o.id]!; const w = Math.min(38, Math.max(24, LOCK * pps - 2)); return <button key={`${x.i}-${o.j}`} className={`ability ${o.bad ? 'bad' : ''}`} aria-pressed={hitSel === null && x.i === sel} aria-label={`${s.name}，${clock(o.t, 1)}`} data-tip={`${describe(s, skills, job)}\n${clock(o.t, 1)}`} style={{ left: o.t * pps, width: w, height: w }} onPointerDown={(e) => grab(e, { id: o.id, from: x.i, j: o.j })} onClick={tap(() => select(x.i))}><SkillIcon id={o.id} /></button>; }))}
            </div></div>
          {view.cooldowns && dots.map((row, i) => <div key={row[0]![0]} className="lane">{gutter(<span className="word" data-tip={row.map(([, g]) => g.name).join('、')}>{(!i && job.dotsName) || (row[0]![1].short ?? row[0]![1].name)}</span>, LANE)}<Dots gauges={row} rows={rows} pps={pps} width={width} /></div>)}
          {view.cooldowns && large.map(([id, g]) => (
            <div key={id} className="lane">{gutter(g.name, LANE)}
              <div className={`track amounts ${g.tone}`} style={{ width, height: LANE }} role="img" aria-label={`每個 GCD 之後的${g.name}`}>
                {rows.map((x, i) => { const n = x.gauges[id]!; return n === (rows[i - 1]?.gauges[id] ?? g.start ?? 0) ? null : <span key={x.i} style={{ left: x.t * pps + 4 }}>{n}</span>; })}
              </div></div>
          ))}
          {view.cooldowns && lanes.map((id) => <div key={id} className="lane">{gutter(<span className="mini" data-tip={describe(skills[id]!, skills, job)} role="img" aria-label={skills[id]!.name}><SkillIcon id={id} /></span>, LANE)}<Bars id={id} skills={skills} uses={uses[id]!} rows={rows} total={r.total} pps={pps} width={width} /></div>)}
          <div className="lane rest"><div className="gut" /></div>
        </div>
      </div>

      <MiniMap result={r} skills={skills} raids={view.raid ? raids : []} scroller={scroller} pps={pps} width={width} />

      {hit && hitSel !== null ? (
        <div className="picked">
          <span className="where">王的招式</span>
          <Segments label="種類" value={hit.kind} options={HITS} onChange={(kind) => setHits(hits.map((h, i) => (i === hitSel ? { ...h, kind } : h)))} />
          <label>名稱<input type="text" value={hit.name} maxLength={16} placeholder="可以不填" onChange={(e) => setHits(hits.map((h, i) => (i === hitSel ? { ...h, name: e.target.value } : h)), 'hit-name')} /></label>
          <Seconds label="開始" value={hit.t} minutes onChange={(t) => setHits(hits.map((h, i) => (i === hitSel ? { ...h, t } : h)))} />
          <Seconds label="長度" value={hit.d} onChange={(d) => setHits(hits.map((h, i) => (i === hitSel ? { ...h, d: Math.max(0.5, d) } : h)))} />
          <span className="grow" />
          <button className="icon" aria-label="刪除這個招式" data-tip="刪除這個招式（Delete）" onClick={() => removeHit(hitSel)}><Icon name="trash" size={18} /></button>
        </div>
      ) : (
        <div className="picked">
          <span className="where">第 {sel + 1} 個，{clock(row.t, 2)}</span>
          <span className="big" role="img" aria-label={skills[row.as ?? row.id]!.name} data-tip={describe(skills[row.as ?? row.id]!, skills, job)}><SkillIcon id={row.as ?? row.id} /></span>
          {row.abilities.map((o) => <button key={o.j} className="taken" aria-label={`拿掉${skills[o.id]!.name}`} data-tip={`拿掉${skills[o.id]!.name}`} onClick={() => { const q = copySteps(steps); q[sel]!.o.splice(o.j, 1); edit(q, sel); }}><span><SkillIcon id={o.id} /></span><Icon name="close" size={14} /></button>)}
          <span className={row.clip ? 'room bad' : 'room'}>{row.clip ? `超出 ${row.clip.toFixed(2)} 秒` : free > 0 ? `還能插 ${free} 個` : row.abilities.length ? '插滿了' : row.cast ? '詠唱太長，插不進去' : '這一格插不進去'}</span>
          <span className="grow" />
          <button className="line" onClick={() => change({ loop: [sel, Math.max(sel, b)] })}>設為循環起點</button>
          <button className="line" onClick={() => change({ loop: [Math.min(sel, a), sel] })}>設為循環終點</button>
          <button className="line" onClick={addLoop}><Icon name="plus" size={18} />最後接一輪</button>
          <button className="icon" aria-label="往前移" data-tip="往前移" disabled={first === 0} onClick={stepBack}><Icon name="left" size={18} /></button>
          <button className="icon" aria-label="往後移" data-tip="往後移" disabled={final === rows.length - 1} onClick={stepOn}><Icon name="right" size={18} /></button>
          <button className="icon" aria-label="刪除這個 GCD" data-tip="刪除這個 GCD（Delete）" disabled={steps.length <= final - first + 1} onClick={removeGcd}><Icon name="trash" size={18} /></button>
        </div>
      )}

      <div className={`message ${now ? (now.hint ? 'hint' : 'bad') : ''}`} role="status">
        <Message problem={now} counts={[hard.length, problems.length - hard.length]} note={note} skills={skills} fine={`冷卻、${job.gcdWord === '魔法' ? '詠唱' : '連擊'}、插技${gauges.length ? '和量譜' : ''}都對得上`} />
        {problems.length > 0 && <button className="line" onClick={nextProblem}>下一個</button>}
        {canPush && <button className="line strong" onClick={autofix}>自動往後挪</button>}
      </div>

      <div className="palette">
        <div className="set"><h2>{job.gcdWord}</h2><div>{palette.filter((x) => x.gcdSkill).map(offer)}</div><FileButton label="匯入圖示" multiple onFiles={(f) => { void p.takePictures(f).then(setNote); }} /></div>
        <div className="set"><h2>能力技</h2><div>{palette.filter((x) => !x.gcdSkill).map(offer)}</div></div>
      </div>
      <div className="ghost" ref={ghost}>{drag && <SkillIcon id={drag.id} />}</div>
    </div>
  );
}

function Message({ problem, counts, note, skills, fine }: { problem: Problem | undefined; counts: [number, number]; note: string; skills: SkillSet; fine: string }) {
  if (!problem) return <span>{note || fine}</span>;
  const [bad, hints] = counts;
  const total = [bad && `${bad} 個地方要調整`, hints && `${hints} 個提醒`].filter(Boolean).join('，');
  return <span>{note && `${note}。`}{total}。第 {problem.i + 1} 個 GCD：{problem.text.split(/(@[\w-]+)/).map((x, i) => (x[0] === '@' ? <span key={i} className="named"><i><SkillIcon id={x.slice(1)} /></i>{skills[x.slice(1)]?.name}</span> : x))}</span>;
}

function GcdField({ gcd, set, hint }: { gcd: number; set: (n: number) => void; hint: string }) {
  const [text, setText] = useState<string | null>(null);
  const n = Number(text);
  const ok = text === null || (n >= MIN_GCD && n <= MAX_GCD);
  return (
    <>
      <label htmlFor="gcd" className="name">GCD</label>
      <div className={ok ? 'stepper' : 'stepper bad'}>
        <button aria-label="GCD 減 0.01 秒" onClick={() => { setText(null); set(gcd - 0.01); }}><Icon name="minus" size={18} /></button>
        <input id="gcd" inputMode="decimal" value={text ?? gcd.toFixed(2)} onFocus={(e) => e.target.select()} onChange={(e) => { const s = e.target.value.replace(/[^0-9.]/g, '').slice(0, 5); setText(s); const v = Number(s); if (v >= MIN_GCD && v <= MAX_GCD) set(v); }} onBlur={() => setText(null)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'ArrowUp') { e.preventDefault(); setText(null); set(gcd + 0.01); } if (e.key === 'ArrowDown') { e.preventDefault(); setText(null); set(gcd - 0.01); } }} />
        <button aria-label="GCD 加 0.01 秒" onClick={() => { setText(null); set(gcd + 0.01); }}><Icon name="plus" size={18} /></button>
      </div>
      <span className="hint">{ok ? hint : `請輸入 ${MIN_GCD.toFixed(2)} 到 ${MAX_GCD.toFixed(2)}`}</span>
    </>
  );
}

/** Seconds, or minutes and seconds as 1:30. */
function Seconds({ label, value, minutes, onChange }: { label: string; value: number; minutes?: boolean; onChange: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => {
    if (text === null) return;
    const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(text.trim());
    if (m) onChange(Number(m[1] ?? 0) * 60 + Number(m[2]));
    setText(null);
  };
  return <label>{label}<input type="text" className="short" value={text ?? (minutes ? clock(value, 1) : String(value))} onChange={(e) => setText(e.target.value.slice(0, 8))} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />{!minutes && '秒'}</label>;
}

function Ruler({ total, pps, width }: { total: number; pps: number; width: number }) {
  const every = pps < 34 ? 10 : 5;
  return <div className="track" style={{ width, height: 46 }}>{Array.from({ length: Math.floor(total / every) + 1 }, (_, i) => i * every).map((t) => <span key={t} className={t % 30 ? 'tick' : 'tick strong'} style={{ left: t * pps }}>{clock(t)}</span>)}</div>;
}

/** Gauges of a few units, one dot for each. */
function Dots({ gauges, rows, pps, width }: { gauges: [string, Gauge][]; rows: Row[]; pps: number; width: number }) {
  // all dots of one GCD, and a gap between two gauges, have to fit even into the shortest one
  const places = gauges.flatMap(([id, g], i) => Array.from({ length: g.max }, (_, k) => ({ id, k, tone: g.tone, x: gauges.slice(0, i).reduce((n, [, o]) => n + o.max + 1, 0) + k + 0.5 })));
  const cells = places.at(-1)!.x + 0.5;
  return (
    <svg className="track" width={width} height={LANE} role="img" aria-label={`每個 GCD 之後剩下的${gauges.map(([, g]) => g.name).join('與')}`}>
      {rows.map((x) => { const step = Math.min(11, ((x.end - x.t) * pps - 8) / cells); return step < 2.6 ? null : <g key={x.i} transform={`translate(${(x.t * pps + 6).toFixed(1)} 13)`}>{places.map((p) => <circle key={`${p.id}${p.k}`} cx={p.x * step} r={step * 0.36} className={`dot ${p.tone}${p.k < x.gauges[p.id]! ? ' on' : ''}`} />)}</g>; })}
    </svg>
  );
}

function Bars({ id, skills, uses, rows, total, pps, width }: { id: string; skills: SkillSet; uses: { t: number; from: number; end: number }[]; rows: Row[]; total: number; pps: number; width: number }) {
  const s = skills[id]!;
  const several = (s.charges ?? 1) > 1;
  // a GCD skill without a cooldown of its own only shows its effect
  const gcd = s.kind === 'gcd' && !s.cool;
  return (
    <div className="track" style={{ width, height: LANE }}>
      {uses.map((u, i) => {
        const lasts = s.lasts ?? 0;
        // a new cast of the same effect replaces what is left of the old one
        const effectEnd = Math.min(u.t + lasts, gcd ? (uses[i + 1]?.t ?? Infinity) : Infinity, total + 1);
        const from = several ? u.from : u.t;
        const end = Math.min(gcd ? effectEnd : u.end, total + 1);
        const covered = rows.filter((x) => x.t >= u.t && x.t < u.t + lasts && (x.as || !skills[x.id]!.part)).length;
        return (
          <div key={i}>
            <div className={gcd ? 'bar effect' : 'bar'} style={{ left: from * pps, width: Math.max(4, (end - from) * pps - 2) }} />
            {!gcd && lasts > 0 && <div className={s.buff ? 'bar buff' : 'bar on'} style={{ left: u.t * pps, width: Math.max(4, (effectEnd - u.t) * pps - 2) }}>{s.buff && !s.instant ? `蓋到 ${covered} 個 GCD` : ''}</div>}
            {!gcd && !lasts && <div className="bar on" style={{ left: u.t * pps, width: 7 }} />}
          </div>
        );
      })}
    </div>
  );
}

function MiniMap({ result, skills, raids, scroller, pps, width }: { result: ReturnType<typeof calculate>; skills: SkillSet; raids: { t: number; d: number }[]; scroller: React.RefObject<HTMLDivElement | null>; pps: number; width: number }) {
  const [box, setBox] = useState({ left: 0, size: 100 });
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const look = () => setBox({ left: (el.scrollLeft / width) * 100, size: Math.min(100, ((el.clientWidth - GUTTER) / width) * 100) });
    look();
    el.addEventListener('scroll', look);
    const size = new ResizeObserver(look);
    size.observe(el);
    return () => { el.removeEventListener('scroll', look); size.disconnect(); };
  }, [scroller, width]);
  const whole = width / pps;
  const go = (e: RPointer<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); const el = scroller.current; if (el) el.scrollLeft = ((e.clientX - b.left) / b.width) * width - (el.clientWidth - GUTTER) / 2; };
  return (
    <div className="map" role="img" aria-label="整份軸的縮圖，按一下跳到那裡" onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); go(e); }} onPointerMove={(e) => { if (e.buttons) go(e); }}>
      <svg viewBox={`0 0 ${whole.toFixed(2)} 34`} preserveAspectRatio="none">
        {raids.map((x) => <rect key={x.t} x={x.t} width={x.d} height="34" fill="rgba(185,168,255,0.28)" />)}
        {result.rows.map((x) => <rect key={x.i} x={x.t} y="8" width={Math.max(0.3, x.end - x.t - 0.25)} height="12" fill={{ main: '#2d8c94', second: '#17a589', third: '#93ad35' }[skills[x.id]!.tone ?? 'main']} />)}
        {result.rows.flatMap((x) => x.abilities.map((o) => <rect key={`${x.i}-${o.j}`} x={o.t} y="23" width="0.45" height="5" fill="#e4fff8" />))}
        {result.problems.map((x, i) => <rect key={i} x={result.rows[x.i]!.t} y="3" width="1.2" height="3" fill={x.hint ? '#ffd27a' : '#ff9f8a'} />)}
      </svg>
      <span style={{ left: `${Math.min(box.left, 100 - box.size)}%`, width: `${box.size}%` }} />
    </div>
  );
}

function PlanMenu({ plan, plans, openPlan, removePlan, newPlan, copyPlan, addSample }: Props) {
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setSure(false);
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); };
  }, [open]);
  const then = (fn: () => void) => () => { fn(); setOpen(false); };
  return (
    <div className="menu" ref={box}>
      <button className="line" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="down" size={18} />換一份</button>
      {open && (
        <div className="sheet">
          <div className="plans">{plans.map((x) => <button key={x.id} aria-pressed={x.id === plan.id} onClick={then(() => openPlan(x.id))}><span>{x.name || '未命名'}</span><small>{x.steps.length} 個 GCD</small></button>)}</div>
          <div className="more">
            <button className="line" onClick={then(newPlan)}>新增空白</button>
            <button className="line" onClick={then(copyPlan)}>複製這份</button>
            <button className="line" onClick={then(addSample)}>加入範例</button>
            <button className="line" disabled={plans.length < 2} onClick={() => { if (sure) then(() => removePlan(plan.id))(); else setSure(true); }}>{sure ? '確定刪除' : '刪除這份'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
