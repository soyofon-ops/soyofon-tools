import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as Key, type PointerEvent as Press } from 'react';
import { attackName } from '../../shared/mitigation/attacks';
import { clock, coverOf, FEW, leftAfter, LOW, openAt, placeBefore, reached, stack, tenThousands, whyNot } from '../../shared/mitigation/calc';
import { LEAST_ZOOM, MOST_ZOOM } from '../../shared/mitigation/file';
import { mitigationsOf, type Mitigation } from '../../shared/mitigation/skills';
import type { Hit, Timeline, Use } from '../../shared/mitigation/types';
import { Icon } from '../ui/Icon';
import { HitSheet } from './HitSheet';
import { Back, JobIcon, jobName, Shared } from './parts';

const GUTTER = 176;
const CARD = { width: 116, height: 26, gap: 4 };
/** With more rows than this the attacks get a scrollbar of their own, or they would leave no room for the people. */
const MOST_ROWS = 3;
const CARD_ROW = CARD.height + CARD.gap;
const LANE = 30;
const ROW = 37;
const SPEEDS = [1, 2, 4];
/** While it plays, the view moves along once the line is past this share of it. */
const AHEAD = 0.6;
/** Pointer travel that makes a press a drag. */
const SLACK = 4;

let count = 0;
const newId = (kind: 'h' | 'u') => `${kind}${Date.now().toString(36)}-${++count}`;

interface Drag { skill: Mitigation; who: number; /** The one that is moved. None for a new one. */ use?: Use; from: number; x: number; y: number; t: number | null; moved: boolean }

export function Board({ timeline: tl, level, zoom, setZoom, change, undo, back, edit, copy }: {
  timeline: Timeline; level: string; zoom: number; setZoom: (z: number) => void; change: (patch: Partial<Timeline>, tag?: string) => void; undo: (() => void) | null; back: () => void; edit: () => void; copy: () => void;
}) {
  const { edits } = useContext(Shared);
  const kits = useMemo(() => tl.team.map((m) => mitigationsOf(m.job, edits)), [tl.team, edits]);
  const [hitId, setHitId] = useState(tl.hits[0]?.id);
  const [who, setWho] = useState(() => Math.max(0, tl.team.findIndex((m) => m.job)));
  const [useId, setUseId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ hit: Hit; fresh: boolean } | null>(null);
  const [say, setSay] = useState('');
  const [drag, setDrag] = useState<Drag | null>(null);
  const [now, setNow] = useState(0);
  /** A time was picked, and not an attack: what is shown is that moment. */
  const [free, setFree] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const board = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);

  const hit = free ? reached(tl.hits, now) : tl.hits.find((h) => h.id === hitId) ?? tl.hits[0];
  const use = tl.uses.find((u) => u.id === useId);
  const cover = useMemo(() => (hit ? coverOf(tl, hit, kits) : []), [tl, hit, kits]);
  const open = useMemo(() => (free ? openAt(tl, now, kits) : []), [free, tl, now, kits]);
  const lit = new Set((free ? open : cover).map((c) => c.use.id));
  // room behind the end, to drag something there
  const span = Math.max(180, tl.length) + 15;
  const wide = span * zoom;

  const left = tl.hits.map((h) => Math.max(2, h.t * zoom - CARD.width / 2));
  const rows = stack(left, CARD.width + CARD.gap);
  const deep = Math.max(1, ...rows.map((r) => r + 1));
  // The board scrolls sideways, so the bar of the attacks stays at its right edge and moves the cards itself.
  const bosses = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState(0);
  const crowded = deep > MOST_ROWS;
  const show = (row: number) => { const b = bar.current; if (b) b.scrollTop = Math.min(row * CARD_ROW, Math.max(b.scrollTop, (row - MOST_ROWS + 1) * CARD_ROW)); };
  const hitRow = rows[tl.hits.findIndex((h) => h.id === hit?.id)] ?? 0;
  useEffect(() => show(hitRow), [hitRow, hit?.id, crowded]);
  useEffect(() => {
    if (!crowded) { setUp(0); return; }
    const wheel = (e: WheelEvent) => {
      const b = bar.current!;
      const was = b.scrollTop;
      if (e.shiftKey || e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      b.scrollTop += e.deltaY;
      if (b.scrollTop !== was) e.preventDefault();
    };
    const el = bosses.current!;
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [crowded]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(at) {
      const more = Math.max(0, at - last) / 1000 * speed;
      last = Math.max(last, at);
      setNow((t) => Math.min(tl.length, t + more));
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, tl.length]);
  useEffect(() => {
    if (!playing) return;
    if (now >= tl.length) setPlaying(false);
    const b = board.current!;
    const room = b.clientWidth - GUTTER;
    const x = now * zoom;
    if (x < b.scrollLeft) b.scrollLeft = x;
    else if (x > b.scrollLeft + room * AHEAD) b.scrollLeft = x - room * AHEAD;
  }, [playing, now, zoom, tl.length]);

  const seek = (t: number) => { setNow(t); setFree(true); setUseId(null); setSay(''); };
  const toggle = () => { if (!playing) seek(now >= tl.length ? 0 : now); setPlaying(!playing); };
  const pickHit = (h: Hit) => { setPlaying(false); setFree(false); setHitId(h.id); setNow(h.t); setUseId(null); setSay(''); };
  const pickUse = (u: Use) => { setPlaying(false); setUseId(u.id); setWho(u.who); setSay(''); };
  const timeAt = (x: number) => (x - board.current!.getBoundingClientRect().left - GUTTER + board.current!.scrollLeft) / zoom;
  const half = (t: number) => Math.min(span, Math.max(0, Math.round(t * 2) / 2));
  const aim = (e: Press) => {
    if (e.type === 'pointerdown') {
      if (e.button || (e.target as HTMLElement).closest('.gutter')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    setPlaying(false);
    // not further than what can be seen, where the line would be lost
    const b = board.current!;
    seek(half(Math.min((b.scrollLeft + b.clientWidth - GUTTER) / zoom, Math.max(b.scrollLeft / zoom, timeAt(e.clientX)))));
  };
  const nudge = (e: Key) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    e.stopPropagation();
    setPlaying(false);
    seek(half(now + (e.key === 'ArrowLeft' ? -0.5 : 0.5)));
  };

  const setUses = (uses: Use[], tag?: string) => change({ uses, length: Math.max(tl.length, ...uses.map((u) => u.t)) }, tag);
  const add = (n: number, skill: string, t: number) => { const id = newId('u'); setUses([...tl.uses, { id, who: n, skill, t }]); setUseId(id); setSay(''); };
  const move = (u: Use, t: number, tag?: string) => {
    const at = Math.min(3600, Math.max(0, Math.round(t * 10) / 10));
    if (at === u.t) return;
    const no = whyNot(tl, kits, u.who, u.skill, at, u.id);
    if (no) setSay(no); else { setSay(''); setUses(tl.uses.map((x) => (x.id === u.id ? { ...x, t: at } : x)), tag); }
  };
  const give = ({ to: _, ...u }: Use, to?: number) => setUses(tl.uses.map((x) => (x.id === u.id ? { ...u, ...(to === undefined ? {} : { to }) } : x)));
  const removeUse = (id: string) => { setUses(tl.uses.filter((u) => u.id !== id)); setUseId(null); setSay(''); };
  const put = (skill: Mitigation) => {
    setPlaying(false);
    if (free) {
      const t = Math.round(now * 10) / 10;
      const no = whyNot(tl, kits, who, skill.id, t);
      if (no) setSay(no); else add(who, skill.id, t);
      return;
    }
    if (!hit) { setSay('先新增王的招式，或把技能直接拖到軸上。'); return; }
    const r = placeBefore(tl, kits, who, skill.id, hit);
    if ('why' in r) setSay(r.why); else add(who, skill.id, r.t);
  };

  const press = (e: Press, skill: Mitigation, n: number, u?: Use) => {
    if (e.button) return;
    dragged.current = false;
    setPlaying(false);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ skill, who: n, use: u, from: e.clientX, x: e.clientX, y: e.clientY, t: u?.t ?? null, moved: false });
  };
  const pull = (e: Press) => {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.from, drag.use ? 0 : e.clientY - drag.y) > SLACK;
    if (!moved) return;
    const r = board.current!.getBoundingClientRect();
    const over = e.clientX > r.left + GUTTER && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
    const t = drag.use ? drag.use.t + (e.clientX - drag.from) / zoom : over ? timeAt(e.clientX) : null;
    dragged.current = true;
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved, t: t === null ? null : half(t) });
  };
  const drop = () => {
    if (!drag) return;
    setDrag(null);
    if (!drag.moved || drag.t === null) return;
    if (drag.use) { setUseId(drag.use.id); move(drag.use, drag.t); return; }
    const no = whyNot(tl, kits, drag.who, drag.skill.id, drag.t);
    if (no) setSay(no); else add(drag.who, drag.skill.id, drag.t);
  };
  const handlers = { onPointerMove: pull, onPointerUp: drop, onPointerCancel: () => setDrag(null) };
  /** A drag ends in a click too, which is not meant. */
  const click = (fn: () => void) => () => { if (dragged.current) dragged.current = false; else fn(); };
  const no = drag?.moved && drag.t !== null ? whyNot(tl, kits, drag.who, drag.skill.id, drag.t, drag.use?.id) : null;

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // as in a player, also right after a click on a button. Enter still presses the button.
      if (e.key === ' ' && !sheet && !e.repeat && !(e.target instanceof HTMLElement && e.target.closest('input:not([type=range]), select, dialog'))) { e.preventDefault(); toggle(); return; }
      if (sheet || (e.target instanceof HTMLElement && e.target.closest('input, select, dialog'))) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo?.(); } else if (use && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removeUse(use.id); } else if (use && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); move(use, use.t + (e.key === 'ArrowLeft' ? -0.5 : 0.5), `move-${use.id}`); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const every = [1, 2, 5, 10, 15, 30, 60].find((s) => s * zoom >= 48)!;
  const ticks = Array.from({ length: Math.floor(span / every) + 1 }, (_, i) => i * every);
  const saveHit = (h: Hit) => {
    const hits = [...tl.hits.filter((x) => x.id !== h.id), h].sort((a, b) => a.t - b.t);
    change({ hits, length: tl.from === 'hand' ? Math.max(60, ...hits.map((x) => x.t + 10)) : Math.max(tl.length, h.t) });
    pickHit(h);
    setSheet(null);
  };
  const freshHit = (): Hit => { const t = Math.min(3600, hit ? hit.t + 15 : 10); return { id: newId('h'), t, name: '全體攻擊', kind: 'aoe', damage: null, taken: Array(8).fill(0) }; };
  const useSkill = use && kits[use.who]!.find((m) => m.id === use.skill);
  const next = tl.hits.find((h) => h.t > now);
  const chip = (u: Use, skill: Mitigation, rest?: number) => <button key={u.id} data-reach={skill.reach === 'party' ? 'party' : 'single'} onClick={() => pickUse(u)}><span className="pic"><JobIcon job={tl.team[u.who]!.job!} skill={u.skill} /></span>{skill.name}<small>{jobName(tl.team[u.who]!.job)}{u.to !== undefined && ` → ${jobName(tl.team[u.to]!.job)}`}</small>{rest !== undefined && <b className="num">剩 {Math.ceil(rest)} 秒</b>}</button>;

  return (
    <div className="page timeline">
      <header className="top">
        <Back to={`${level} 的紀錄`} onClick={back} />
        <input className="title" aria-label="這份減傷軸的名稱" maxLength={40} value={tl.name} onChange={(e) => change({ name: e.target.value }, 'name')} />
        <span className="grow" />
        <button className="line" onClick={edit}>編輯職業和資訊</button><button className="line" onClick={copy}>複製一份</button>
        <button className="icon" aria-label="復原上一步" data-tip="復原" disabled={!undo} onClick={() => undo?.()}><Icon name="undo" size={18} /></button>
      </header>
      <div className="legend">
        <div className="player" role="group" aria-label="播放">
          <button className="line" aria-label="從頭開始" data-tip="從頭開始" onClick={() => { seek(0); board.current!.scrollLeft = 0; }}><Icon name="start" size={18} /></button>
          <button className="go" aria-label={playing ? '暫停' : '播放'} data-tip={`${playing ? '暫停' : '播放'}（空白鍵）`} onClick={toggle}><Icon name={playing ? 'pause' : 'play'} size={20} /></button>
          <span className="num">{clock(now)}<small> / {clock(Math.max(now, tl.length))}</small></span>
          <div className="speed" role="group" aria-label="播放速度">{SPEEDS.map((v) => <button key={v} aria-pressed={v === speed} onClick={() => setSpeed(v)}>{v} 倍</button>)}</div>
        </div>
        <span><i className="party" />全隊減傷</span><span><i className="single" />單人減傷</span><span><i className="cooling" />冷卻中</span><span className="grow" />
        <button className="line small" onClick={() => { setPlaying(false); setSheet({ hit: freshHit(), fresh: true }); }}><Icon name="plus" size={16} />新增王的招式</button>
        <label>縮放<input type="range" min={LEAST_ZOOM} max={MOST_ZOOM} step="0.5" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
      </div>
      <div className="board" ref={board}>
        <div className="inside" style={{ width: GUTTER + wide }}>
          <div className="ruler" role="slider" tabIndex={0} aria-label="時間" aria-valuemin={0} aria-valuemax={span} aria-valuenow={Math.floor(now)} aria-valuetext={clock(now)} onPointerDown={aim} onPointerMove={aim} onKeyDown={nudge}><span className="gutter">時間</span>{ticks.map((t) => <span key={t} className="num" style={{ left: GUTTER + t * zoom }}>{clock(t)}</span>)}<i className="head" style={{ left: GUTTER + now * zoom }} /><b className="num" style={{ left: GUTTER + Math.max(0, now * zoom - 24) }}>{clock(now)}</b></div>
          <div className="bosses" ref={bosses} style={{ height: crowded ? MOST_ROWS * CARD_ROW + 3 : deep * CARD_ROW + 6 }}><span className="gutter">王的招式和傷害</span>
            {crowded && <div className="bar" ref={bar} tabIndex={-1} onScroll={(e) => setUp(e.currentTarget.scrollTop)}><i style={{ height: deep * CARD_ROW + 3 }} /></div>}
            <div className="cards" style={{ transform: `translateY(${-up}px)` }}>
            {tl.hits.map((h, i) => {
              const name = attackName(h.name);
              const damage = h.damage === null ? null : tenThousands(h.damage);
              return <button key={h.id} className="card" data-kind={h.kind} aria-pressed={h === hit} aria-label={`${clock(h.t)}，${name}，${damage ?? '沒填傷害'}`} data-tip={`${name}\n${clock(h.t)}，${h.kind === 'tank' ? '打坦克' : '打全隊'}`} style={{ left: GUTTER + left[i]!, top: 4 + rows[i]! * CARD_ROW, width: CARD.width, height: CARD.height }} onFocus={() => show(rows[i]!)} onClick={() => pickHit(h)}>
                <b>{name}</b><span className="num">{damage ?? '沒填'}</span></button>;
            })}
            </div>
            <i className="head" style={{ left: GUTTER + now * zoom }} />
          </div>
          <div className="people">
            <i className="head" style={{ left: GUTTER + now * zoom }} />
            <div className="grid" aria-hidden="true" style={{ left: GUTTER }}>{ticks.map((t) => <i key={t} style={{ left: t * zoom }} />)}{tl.hits.map((h) => <i key={h.id} className={h === hit ? 'at' : 'hit'} style={{ left: h.t * zoom }} />)}</div>
            {tl.team.map((m, i) => {
              const kit = kits[i]!;
              const mine = i === who;
              const rest = leftAfter(tl, hit, i);
              const low = rest !== null && rest / m.hp < LOW;
              // a lane for each skill that is there, and for the one that is just being brought
              const lanes = mine ? kit.filter((s) => tl.uses.some((u) => u.who === i && u.skill === s.id) || (drag?.moved && drag.who === i && drag.skill.id === s.id)) : [];
              const lane = (id: string) => Math.max(0, lanes.findIndex((s) => s.id === id)) * LANE;
              return (
                <div className="person" key={i} data-open={mine || undefined} style={{ height: mine ? Math.max(1, lanes.length) * LANE + 7 : ROW }}>
                  <button className="gutter" aria-pressed={mine} data-low={low || undefined} data-given={use?.to === i || undefined} data-empty={!m.job || undefined} aria-label={`${jobName(m.job)}${rest === null ? '' : `，剩 ${tenThousands(rest)}${low ? '，血很低' : ''}`}`} onClick={() => { setWho(i); setSay(''); }}>
                    <span className="grow">{jobName(m.job)}</span>{rest !== null && <><span className="health"><i style={{ width: `${(rest / m.hp) * 100}%` }} /></span><span className="num">{tenThousands(rest)}</span></>}
                  </button>
                  {tl.uses.filter((u) => u.who === i).map((u) => {
                    const s = kit.find((x) => x.id === u.skill);
                    if (!s) return null;
                    const t = drag?.use?.id === u.id && drag.t !== null ? drag.t : u.t;
                    const long = Math.max(26, s.lasts * zoom - 2);
                    const top = 5 + lane(s.id);
                    const given = u.to === undefined ? null : jobName(tl.team[u.to]!.job);
                    const label = given === null ? (long > 44 + 12 * s.name.length ? s.name : '') : long > 72 ? `→ ${given.slice(0, 2)}` : long > 56 ? given.slice(0, 2) : '';
                    return (
                      <div key={u.id}>
                        {mine && s.recast > s.lasts && <i className="wait" style={{ left: GUTTER + t * zoom + long, top: top + 12, width: Math.max(0, Math.min(span, t + s.recast) * zoom - t * zoom - long) }} />}
                        <button className="use" data-reach={s.reach === 'party' ? 'party' : 'single'} data-lit={lit.has(u.id) || undefined} data-bad={(no && drag?.use?.id === u.id) || undefined} aria-pressed={u.id === useId} aria-label={`${s.name}，${jobName(m.job)}${given === null ? '' : `給${given}`}，${clock(u.t)}`} data-tip={`${s.name}${given === null ? '' : ` → ${given}`}\n${clock(t)} 起 ${s.lasts} 秒，冷卻 ${s.recast} 秒`}
                          style={{ left: GUTTER + t * zoom, top, width: long }} onPointerDown={(e) => press(e, s, i, u)} {...handlers} onClick={click(() => pickUse(u))}>
                          <JobIcon job={m.job!} skill={s.id} />{label && <span>{label}</span>}
                        </button>
                      </div>
                    );
                  })}
                  {mine && drag?.moved && !drag.use && drag.t !== null && <span className="ghost" data-bad={no ? true : undefined} style={{ left: GUTTER + drag.t * zoom, top: 5 + lane(drag.skill.id), width: Math.max(26, drag.skill.lasts * zoom - 2) }} />}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <section className="detail" aria-label="選中的招式">
        {use && useSkill ? (<>
          <div className="line1"><b className="num">{clock(use.t)}</b><span className="pic"><JobIcon job={tl.team[use.who]!.job!} skill={use.skill} /></span><b>{useSkill.name}</b><span>{jobName(tl.team[use.who]!.job)}，{useSkill.lasts} 秒，冷卻 {useSkill.recast} 秒</span><span className="grow" />
            <button className="line" onClick={() => move(use, use.t - 0.5, `move-${use.id}`)}>早 0.5 秒</button><button className="line" onClick={() => move(use, use.t + 0.5, `move-${use.id}`)}>晚 0.5 秒</button><button className="line danger" onClick={() => removeUse(use.id)}>拿掉</button><button className="icon" aria-label={free ? `回到 ${clock(now)}` : '回到王的招式'} onClick={() => setUseId(null)}><Icon name="close" size={16} /></button></div>
          {useSkill.reach === 'one' && <div className="given" role="group" aria-label="給誰"><b>給誰</b>
            {tl.team.map((m, i) => (m.job || use.to === i) && <button key={i} aria-pressed={use.to === i} onClick={() => give(use, i)}>{jobName(m.job)}</button>)}
            <button aria-pressed={use.to === undefined} onClick={() => give(use)}>沒選</button></div>}
        </>) : free ? (<>
          <div className="line1 now"><b className="num">{clock(now)}</b><b>這時開著的減傷</b><span className="grow" /><span className="next">{next ? `下一招：${attackName(next.name)}，${Math.ceil(next.t - now)} 秒後` : '後面沒有招式了'}</span></div>
          <div className="covers">
            {open.map(({ use: u, skill, rest }) => chip(u, skill, rest))}
            {!open.length && <span>這時沒有減傷</span>}
          </div>
        </>) : hit ? (
          <div className="line1"><b className="num">{clock(hit.t)}</b><b>{attackName(hit.name)}</b><span>{hit.kind === 'tank' ? '打坦克' : '打全隊'}</span><span className="grow" /><button className="line" onClick={() => setSheet({ hit: { ...hit, name: attackName(hit.name) }, fresh: false })}>編輯這一招</button></div>
        ) : <div className="line1"><span>還沒有王的招式。先按「新增王的招式」，再把減傷排上去。</span></div>}
        {hit && !use && !free && <div className="covers">
          {cover.map(({ use: u, skill }) => chip(u, skill))}
          {cover.length < FEW && <span className="warn">這一下{cover.length ? `只有 ${cover.length} 個` : '沒有'}減傷</span>}
        </div>}
      </section>
      <footer className="kit">
        <b>{jobName(tl.team[who]!.job)}</b>
        <div className="skills">
          {kits[who]!.map((s) => <button key={s.id} data-reach={s.reach === 'party' ? 'party' : 'single'} aria-label={`放上${s.name}`} data-tip={`${s.name}\n${s.reach === 'party' ? '全隊減傷' : '單人減傷'}，${s.lasts} 秒，冷卻 ${s.recast} 秒${s.charges > 1 ? `，可存 ${s.charges} 次` : ''}`} onPointerDown={(e) => press(e, s, who)} {...handlers} onClick={click(() => put(s))}><span className="pic"><JobIcon job={tl.team[who]!.job!} skill={s.id} /></span>{s.name}</button>)}
          {!tl.team[who]!.job && <span>這個位置空著，到「編輯職業和資訊」選職業。</span>}
        </div>
        <span className="help" role="status" data-bad={!!(no ?? say) || undefined}>{no ?? (say || `點技能放到${free ? ` ${clock(now)}` : '選中的招式前'}，或直接拖到軸上。冷卻還沒好會擋下來並說明。`)}</span>
      </footer>
      {drag?.moved && !drag.use && <span className="carried" style={{ left: drag.x, top: drag.y } as CSSProperties}><JobIcon job={tl.team[drag.who]!.job!} skill={drag.skill.id} /></span>}
      {sheet && <HitSheet timeline={tl} hit={sheet.hit} close={() => setSheet(null)} save={saveHit} remove={sheet.fresh ? null : () => { change({ hits: tl.hits.filter((h) => h.id !== sheet.hit.id) }); setSheet(null); }} />}
    </div>
  );
}
