import { useEffect, useMemo, useRef, useState } from 'react';
import { MOODS, mouthAt, paramName, type Figure, type FigureSettings } from '../../shared/figure';
import { FIGURE_HIGH, FIGURE_LOW } from '../../shared/figure-layout';
import type { AppState } from '../../shared/types';
import type { Desk } from '../../shared/secretary';
import type { Stage } from '../figure/stage';
import { useStage, type Failure } from '../figure/useStage';
import { Icon } from '../ui/Icon';
import { Row, Segments } from '../ui/controls';
import { useDesk } from './useDesk';

const act = window.api.desk.do;
const set = (patch: Partial<FigureSettings>) => act({ type: 'look', patch });

function Slider({ id, label, value, min, max, step = 1, show, onChange }: { id: string; label: string; value: number; min: number; max: number; step?: number; show?: string; onChange: (v: number) => void }) {
  // the value comes back from the other windows a moment later; until then the handle stays under the pointer
  const [held, setHeld] = useState<number | null>(null);
  useEffect(() => { if (held === null) return; const t = setTimeout(() => setHeld(null), 500); return () => clearTimeout(t); }, [held]);
  return <div className="slider"><label htmlFor={id}><span>{label}</span><span>{show ?? value}</span></label><input id={id} type="range" min={min} max={max} step={step} value={held ?? value} onChange={(e) => { const v = Number(e.target.value); setHeld(v); onChange(v); }} /></div>;
}

function Pick<T extends string | number>({ label, value, options, none, onChange }: { label: string; value: T | null; options: { id: T; name: string }[]; none: string; onChange: (v: T | null) => void }) {
  return (
    <select aria-label={label} value={value === null ? '' : String(options.findIndex((o) => o.id === value))} onChange={(e) => onChange(e.target.value === '' ? null : options[Number(e.target.value)]!.id)}>
      <option value="">{none}</option>
      {options.map((o, i) => <option key={o.id} value={i}>{o.name}</option>)}
    </select>
  );
}

function Import({ desk }: { desk: Desk }) {
  const [url, setUrl] = useState('');
  const [sure, setSure] = useState<string | null>(null);
  const busy = !!desk.loading;
  const [adding, setAdding] = useState(false);
  const count = desk.figures.length;
  useEffect(() => { setAdding(false); }, [count]);
  const open = adding || !count || busy || !!desk.problem;
  return (
    <section>
      <h2>模型</h2>
      {desk.figures.length > 0 && (
        <ul className="models">
          {desk.figures.map((f) => (
            <li key={f.id} data-on={f.id === desk.settings.figure || undefined}>
              <button className="open" aria-pressed={f.id === desk.settings.figure} onClick={() => act({ type: 'set', patch: { figure: f.id } })}><b>{f.name}</b><small>{f.faces.length} 個表情，{f.actions.filter((a) => a.motion !== null).length + f.idles} 個動作，{f.spots.length} 個可點的部位{f.notes.length ? `。${f.notes.join('，')}` : ''}</small></button>
              <button className={`line ${sure === f.id ? 'danger' : 'soft'}`} onBlur={() => setSure(null)} onClick={() => { if (sure === f.id) { setSure(null); act({ type: 'figure.remove', id: f.id }); } else setSure(f.id); }}>{sure === f.id ? '確定移除' : '移除'}</button>
            </li>
          ))}
        </ul>
      )}
      {!open ? <button className="line add" onClick={() => setAdding(true)}><Icon name="plus" />加入別的模型</button> : <>
      <form className="bring" onSubmit={(e) => { e.preventDefault(); if (url.trim()) { act({ type: 'figure.link', url }); setUrl(''); } }}>
        <input type="text" aria-label="Google 雲端硬碟連結" placeholder="貼上 Google 雲端硬碟的資料夾連結" value={url} disabled={busy} onChange={(e) => setUrl(e.target.value)} />
        <button className="line" disabled={busy || !url.trim()}>匯入</button>
      </form>
      <div className="buttons"><button disabled={busy} onClick={() => act({ type: 'figure.folder' })}>選資料夾</button><button disabled={busy} onClick={() => act({ type: 'figure.zip' })}>選 ZIP</button></div>
      {desk.loading ? <p className="hint after" role="status">{desk.loading}…</p> : desk.problem ? <p className="error after" role="alert">{desk.problem}</p> : <p className="hint after">支援 Cubism 3 以上（有 .model3.json）。模型只存在這台電腦，請用你有權使用的模型。</p>}
      </>}
    </section>
  );
}

function Core({ desk }: { desk: Desk }) {
  return (
    <section>
      <h2>還差一步：Live2D 的顯示元件</h2>
      <p className="hint">顯示模型要用 Live2D 公司的 Cubism Core。它不能附在這個程式裡，所以由你從 Live2D 官方網站取得一次。按下去就表示你同意<button className="inline" onClick={() => act({ type: 'web', url: 'https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html' })}>它的授權條款</button>。</p>
      <div className="buttons"><button className="main" disabled={!!desk.loading} onClick={() => act({ type: 'core.fetch' })}>同意並下載</button><button disabled={!!desk.loading} onClick={() => act({ type: 'core.pick' })}>我已經有檔案</button></div>
    </section>
  );
}

const Looks = ({ f, s, stage, height }: { f: Figure; s: FigureSettings; stage: Stage | null; height: number }) => {
  const talk = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (talk.current) clearInterval(talk.current); }, []);
  const mouths = useMemo(() => (stage?.params ?? []).map((p) => ({ id: p.id, name: paramName(p.id, f.names) })).filter((p, _, a) => /mouth|lip|嘴|口/i.test(p.id + p.name) || a.length < 40 || p.id === s.mouth), [stage, f, s.mouth]);
  const test = () => {
    if (talk.current) clearInterval(talk.current);
    const line = [...'你好，我是你的秘書，這樣說話看起來自然嗎？'];
    let n = 0;
    stage?.pace(true);
    talk.current = setInterval(() => { stage?.mouth(mouthAt(line[n] ?? '', n)); if (n++ > line.length) { clearInterval(talk.current!); stage?.pace(false); } }, 90);
  };
  return (
    <>
      <section>
        <h2>大小與範圍</h2>
        <Slider id="tall" label="大小" value={Math.round(height)} min={FIGURE_LOW} max={Math.min(FIGURE_HIGH, Math.max(FIGURE_LOW + 100, window.screen.availHeight))} step={10} show={`高 ${Math.round(height)}`} onChange={(value) => window.api.send({ type: 'secretary.height', value })} />
        <Slider id="show" label="顯示多少" value={s.show} min={25} max={100} step={5} show={s.show === 100 ? '全身' : `頭往下 ${s.show}%`} onChange={(show) => set({ show })} />
        <p className="hint after">視窗會自動貼合模型的比例。位置直接在桌面上拖動。</p>
      </section>
      <section>
        <h2>自然動作</h2>
        <Row label="待機動作" note={f.idles ? `沒事時輪流播 ${f.idles} 個` : '這個模型沒有待機動作'} disabled={!f.idles} on={s.idle && !!f.idles} onChange={(idle) => set({ idle })} />
        {s.idle && f.idles > 0 && <Slider id="rest" label="兩個動作之間休息" value={s.rest} min={0} max={120} step={5} show={s.rest ? `約 ${s.rest} 秒` : '不休息'} onChange={(rest) => set({ rest })} />}
        <Row label="眨眼" on={s.blink} onChange={(blink) => set({ blink })} />
        {s.blink && <Slider id="blink" label="多久眨一次" value={s.blinkEvery} min={1} max={12} step={0.5} show={`約 ${s.blinkEvery} 秒`} onChange={(blinkEvery) => set({ blinkEvery })} />}
        <Row label="視線跟著滑鼠" on={s.look} onChange={(look) => set({ look })} />
        {s.look && <Slider id="look" label="轉頭幅度" value={s.lookBy} min={0} max={150} step={5} show={`${s.lookBy}%`} onChange={(lookBy) => set({ lookBy })} />}
        <Row label="呼吸和輕微晃動" on={s.breath} onChange={(breath) => set({ breath })} />
        <Row label="頭髮和衣服的擺動" note={f.hasPhysics ? undefined : '這個模型沒有擺動設定'} disabled={!f.hasPhysics} on={s.physics && f.hasPhysics} onChange={(physics) => set({ physics })} />
      </section>
      <section>
        <h2>嘴型</h2>
        <div className="row"><div className="grow">嘴巴參數<small>{stage && !s.mouth && (stage.mouthFound ? `找到「${paramName(stage.mouthFound, f.names)}」` : '沒找到，請自己選一個')}</small></div><Pick label="嘴巴參數" value={s.mouth} options={mouths} none="自動" onChange={(mouth) => set({ mouth })} /></div>
        <Slider id="mouth" label="張開幅度" value={s.mouthBy} min={0} max={200} step={5} show={`${s.mouthBy}%`} onChange={(mouthBy) => set({ mouthBy })} />
        <button className="line" disabled={!stage} onClick={test}>試說一句</button>
      </section>
    </>
  );
};

const Faces = ({ f, s, stage }: { f: Figure; s: FigureSettings; stage: Stage | null }) => (
  <>
    <section>
      <h2>心情和表情</h2>
      <p className="hint">秘書回答時會選一個心情，這裡決定每種心情用哪個表情。</p>
      {MOODS.map((m) => <div key={m} className="row"><div className="grow">{m}</div><Pick label={`${m}的表情`} value={s.moods[m]} options={f.faces} none="不換表情" onChange={(face) => { set({ moods: { ...s.moods, [m]: face } }); if (face !== null) stage?.tryFace(face); }} /></div>)}
      <div className="row"><div className="grow">一直戴著<small>例如眼鏡、貓耳</small></div><Pick label="一直戴著" value={s.worn} options={f.faces} none="沒有" onChange={(worn) => set({ worn })} /></div>
    </section>
    {f.faces.length > 0 && <section><h2>試試表情</h2><div className="chips">{f.faces.map((e) => <button key={e.id} disabled={!stage} onClick={() => stage?.tryFace(e.id)}>{e.name}</button>)}</div></section>}
    {f.actions.length > 0 && <section><h2>試試動作</h2><div className="chips">{f.actions.filter((a) => a.motion !== null && !(a.face !== null && f.faces[a.face]?.name === a.name)).map((a) => <button key={a.id} disabled={!stage} onClick={() => stage?.play(a.id)}>{a.name}</button>)}</div></section>}
    {f.spots.length > 0 && (
      <section>
        <h2>點擊部位</h2>
        <p className="hint">點到這些地方時要做什麼。在左邊的預覽上點就能試。</p>
        {f.spots.map((p) => <div key={p.id} className="row"><div className="grow">{p.name}</div><Pick label={`點${p.name}`} value={s.spots[p.id] === undefined ? p.action : s.spots[p.id]!} options={f.actions} none="沒反應" onChange={(a) => set({ spots: { ...s.spots, [p.id]: a } })} /></div>)}
      </section>
    )}
  </>
);

function Numbers({ f, s, stage }: { f: Figure; s: FigureSettings; stage: Stage | null }) {
  const [find, setFind] = useState('');
  const held = Object.keys(s.held).length;
  const all = (stage?.params ?? []).map((p) => ({ ...p, name: paramName(p.id, f.names) }));
  const q = find.trim().toLowerCase();
  const shown = all.filter((p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
  const free = (id: string) => { const { [id]: _, ...rest } = s.held; set({ held: rest }); };
  return (
    <section>
      <h2>參數</h2>
      <p className="hint">拉動就固定在那個值，不再跟著動作變。按還原就放開。</p>
      <div className="bring"><input type="text" aria-label="找參數" placeholder={`在 ${all.length} 個參數裡找`} value={find} onChange={(e) => setFind(e.target.value)} />{held > 0 && <button className="line" onClick={() => set({ held: {} })}>全部還原（{held}）</button>}</div>
      <div className="params">
        {shown.map((p) => {
          const on = s.held[p.id] !== undefined;
          const v = s.held[p.id] ?? p.usual;
          return (
            <div key={p.id} className="param" data-on={on || undefined}>
              <label htmlFor={`p-${p.id}`}><span>{p.name}{p.name !== p.id && <small>{p.id}</small>}</span><span>{Number(v.toFixed(2))}</span></label>
              <div><input id={`p-${p.id}`} type="range" min={p.min} max={p.max} step={(p.max - p.min) / 200 || 1} value={v} onChange={(e) => set({ held: { ...s.held, [p.id]: Number(e.target.value) } })} /><button aria-label={`還原${p.name}`} title="還原" disabled={!on} onClick={() => free(p.id)}><Icon name="undo" size={18} /></button></div>
            </div>
          );
        })}
        {!shown.length && <p className="hint">{stage ? '沒有符合的參數。' : '模型載入後才看得到參數。'}</p>}
      </div>
    </section>
  );
}

const FAILED: Record<Failure['kind'], string> = {
  core: 'Live2D 的顯示元件沒有啟動，模型本身沒有問題。再試一次，還是不行就重新下載元件。',
  webgl: '這台電腦的繪圖加速（WebGL）打不開，所以畫不出模型。重新開機或更新系統後再試。',
  model: '這個模型打不開，可能是檔案不完整，或版本比顯示元件新。',
};

/** macOS gives a program no WebGL when the way to it has anything but plain letters in it (seen on 15.0.1) */
const ODD_PATH = '小工具放在有中文的路徑裡，macOS 就不給繪圖加速，所以畫不出模型。結束小工具，把程式改成英文名稱（例如 DesktopTools），放在「應用程式」裡再打開。';

export function FigurePage({ app }: { app: AppState }) {
  const desk = useDesk();
  const { box, stage, state, why, again } = useStage(desk, undefined, (_, w, h) => setRatio(h / w));
  const [ratio, setRatio] = useState(1.4);
  const [tab, setTab] = useState<'look' | 'faces' | 'params'>('look');
  const [sure, setSure] = useState(false);
  if (!desk) return null;
  const f = desk.figures.find((x) => x.id === desk.settings.figure);
  const s = desk.look;
  return (
    <>
      <Import desk={desk} />
      {!desk.core && f && <Core desk={desk} />}
      {f && s && desk.core && (
        <div className="fitting">
          <div className="mirror">
            <div className="glass"><div ref={box} style={{ width: Math.min(232, 331 / ratio), height: Math.min(331, 232 * ratio) }} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); stage?.look(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); }} onPointerLeave={() => stage?.look(0, 0)} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); stage?.click(e.clientX - r.left, e.clientY - r.top); }} /></div>
            {state === 'loading' && <p className="hint" role="status">正在載入…</p>}
            {state === 'failed' && why && <div className="failed" role="alert">
              <p>{why.kind === 'webgl' && app.oddPath ? ODD_PATH : FAILED[why.kind]}</p>
              <div className="buttons"><button onClick={again}>再試一次</button>{why.kind === 'core' && <button disabled={!!desk.loading} onClick={() => act({ type: 'core.fetch' })}>重新下載元件</button>}</div>
              <small>{why.detail}</small>
            </div>}
            <button className={`line ${sure ? 'danger' : 'soft'}`} onBlur={() => setSure(false)} onClick={() => { if (sure) act({ type: 'look.reset' }); setSure(!sure); }}>{sure ? '確定全部還原' : '全部還原'}</button>
          </div>
          <div className="knobs">
            <Segments label="要調整的部分" value={tab} options={[{ id: 'look', name: '外觀' }, { id: 'faces', name: '表情與動作' }, { id: 'params', name: '參數' }]} onChange={setTab} />
            {tab === 'look' ? <Looks f={f} s={s} stage={stage} height={app.figureHeight} /> : tab === 'faces' ? <Faces f={f} s={s} stage={stage} /> : <Numbers f={f} s={s} stage={stage} />}
          </div>
        </div>
      )}
    </>
  );
}
