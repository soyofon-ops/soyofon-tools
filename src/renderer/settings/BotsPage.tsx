import { useEffect, useRef, useState } from 'react';
import { foldersOf, MAX_BOTS, MAX_FOLDERS, nameOf, whereOf, type Ability, type Bot, type Mode } from '../../shared/secretary';
import { Icon } from '../ui/Icon';
import { Segments, Switch } from '../ui/controls';
import { EFFORT_NAMES, EFFORT_NOTES, FABLE_NOTE, MODEL_NAMES } from './SecretaryPage';
import { useDesk, useDraft } from './useDesk';

const act = window.api.desk.do;
const ABILITIES: { id: Ability; name: string }[] = [{ id: 'think', name: '只靠想' }, { id: 'web', name: '上網查' }];
const NOTES: Record<Ability, string> = { think: '寫作、整理、比較、挑錯，不碰外面的東西。', web: '可以搜尋和讀網頁，會附上來源。' };
const MODES: { id: Mode; name: string }[] = [{ id: 'manual', name: '每次先問' }, { id: 'edits', name: '直接改檔' }, { id: 'plan', name: '只做計畫' }, { id: 'auto', name: '自動判斷' }];
const MODE_NOTES: Record<Mode, string> = { manual: '改檔案和執行指令前都先問你', edits: '直接改檔案，執行指令前先問你', plan: '只看不改，把要怎麼做寫成計畫', auto: 'Claude 自己判斷，擋下危險的' };

function Card({ b, open, toggle, same }: { b: Bot; open: boolean; toggle: () => void; same: boolean }) {
  const set = (patch: Partial<Omit<Bot, 'id' | 'folder' | 'more'>>) => act({ type: 'bot.set', id: b.id, patch });
  const [name, setName, nameDone] = useDraft(b.name, (v) => set({ name: v }));
  const [skill, setSkill, skillDone] = useDraft(b.skill, (v) => set({ skill: v }));
  const [style, setStyle, styleDone] = useDraft(b.style, (v) => set({ style: v }));
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!open) setSure(false); }, [open]);
  const problem = !b.name.trim() ? '還沒取名字，秘書找不到它' : same ? '名字和別的子機器人一樣，請改一個' : '';
  return (
    <li className="card" data-off={!b.on || undefined}>
      <div className="cardhead">
        <button className="open" aria-expanded={open} onClick={toggle}><b>{b.name || '（沒有名字）'}</b><small className={problem ? 'bad' : ''}>{problem || `${b.folder ? `只做${whereOf(foldersOf(b))}。` : ''}${b.skill || '還沒寫專長'}`}</small></button>
        <Switch label={`使用${b.name}`} on={b.on} onChange={(on) => set({ on })} />
        <span className="turn" data-open={open || undefined}><Icon name="down" /></span>
      </div>
      {open && (
        <div className="cardbody">
          <div className="fields">
            <label style={{ width: 170 }}>名稱<input type="text" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} onBlur={nameDone} /></label>
            <label style={{ flex: 1, minWidth: 220 }}>專長（秘書靠這個決定交給誰）<input type="text" maxLength={300} value={skill} placeholder="例如：查旅遊資訊、排行程" onChange={(e) => setSkill(e.target.value)} onBlur={skillDone} /></label>
          </div>
          <label className="long">做事方式和語氣<textarea rows={3} maxLength={2000} value={style} placeholder="例如：先列三個選項再推薦一個，價格用台幣" onChange={(e) => setStyle(e.target.value)} onBlur={styleDone} /></label>
          <div className="row"><div className="grow">工作目錄<small>{!b.folder ? '選了以後，它只做這些目錄裡的工作' : b.more.length ? '指令從主要目錄開始執行' : '可以再加，讓它同時看好幾個目錄'}</small></div>
            <button className="line" disabled={foldersOf(b).length >= MAX_FOLDERS} onClick={() => act({ type: 'bot.folder', id: b.id })}>{!b.folder ? '選工作目錄' : foldersOf(b).length >= MAX_FOLDERS ? `最多 ${MAX_FOLDERS} 個` : '加一個目錄'}</button></div>
          {b.folder && <ul className="folders">{foldersOf(b).map((f, i) => (
            <li key={f}><Icon name="folder" /><div className="grow"><b>{nameOf(f)}</b><small className="path">{f}</small></div>
              {b.more.length > 0 && (i ? <button className="quiet" aria-label={`把${nameOf(f)}設為主要`} onClick={() => act({ type: 'bot.folder.main', id: b.id, folder: f })}>設為主要</button> : <span className="main">主要</span>)}
              <button className="quiet" aria-label={`移除${nameOf(f)}`} onClick={() => act({ type: 'bot.folder.remove', id: b.id, folder: f })}>移除</button></li>))}</ul>}
          {b.folder ? <>
            <div className="row"><div className="grow">權限模式<small>{MODE_NOTES[b.mode]}</small></div><div className="pick four"><Segments label="權限模式" value={b.mode} options={MODES} onChange={(mode) => set({ mode })} /></div></div>
            <p className="hint under">{b.mode === 'plan' ? `只看${b.more.length ? '這些' : '這個'}目錄，也能看 Git 紀錄和分支，不會改任何東西。` : `讀檔和改檔只限${b.more.length ? '這些' : '這個'}目錄。指令能做的事比較多，也可能上網，重要的目錄先備份。`}</p>
          </> : <div className="row"><div className="grow">能做什麼<small>{NOTES[b.ability]}</small></div><div className="pick"><Segments label="能做什麼" value={b.ability} options={ABILITIES} onChange={(ability) => set({ ability })} /></div></div>}
          <div className="row"><div className="grow">模型</div><div className="pick wide"><Segments label="模型" value={b.model} options={MODEL_NAMES.map((m) => (m.id === 'auto' ? { ...m, name: '和秘書一樣' } : m))} onChange={(model) => set({ model })} /></div></div>
          {b.model === 'fable' && <p className="hint under model">{FABLE_NOTE}</p>}
          <div className="row"><div className="grow">投入程度{b.effort !== 'auto' && <small>{EFFORT_NOTES[b.effort]}</small>}</div><div className="pick wide"><Segments label="投入程度" value={b.effort} options={EFFORT_NAMES.map((e) => (e.id === 'auto' ? { ...e, name: '和秘書一樣' } : e))} onChange={(effort) => set({ effort })} /></div></div>
          <div className="end"><button className={`line ${sure ? 'danger' : 'soft'}`} onClick={() => (sure ? act({ type: 'bot.remove', id: b.id }) : setSure(true))}>{sure ? `確定刪除${b.name}` : '刪除'}</button></div>
        </div>
      )}
    </li>
  );
}

export function BotsPage() {
  const desk = useDesk();
  const [open, setOpen] = useState<string | null>(null);
  const before = useRef<string[] | null>(null);
  const bots = desk?.settings.bots;
  // a new one opens by itself, ready to be filled in
  useEffect(() => {
    if (!bots) return;
    const fresh = before.current && bots.find((b) => !before.current!.includes(b.id));
    if (fresh) setOpen(fresh.id);
    before.current = bots.map((b) => b.id);
  }, [bots]);
  // one that she just added or changed, and that the user wants to see to
  useEffect(() => {
    if (!desk?.opening) return;
    setOpen(desk.opening);
    act({ type: 'bot.opened' });
  }, [desk?.opening]);
  if (!desk || !bots) return null;
  return (
    <section>
      <p className="hint">你只要對秘書交代工作，秘書會照專長分給它們同時做，再把報告彙整給你。也可以直接點名，例如「請{bots[0]?.name || '小研'}查一下」。要新增或修改，跟秘書說一聲也可以。</p>
      <ul className="cards">{bots.map((b) => <Card key={b.id} b={b} same={bots.some((x) => x.id !== b.id && x.name.trim() === b.name.trim())} open={open === b.id} toggle={() => setOpen(open === b.id ? null : b.id)} />)}</ul>
      <button className="line add" disabled={bots.length >= MAX_BOTS} onClick={() => act({ type: 'bot.add' })}><Icon name="plus" />{bots.length >= MAX_BOTS ? `最多 ${MAX_BOTS} 個` : '新增子機器人'}</button>
      <p className="hint after">最多 4 個同時做，其他的排隊。每個子機器人都會用到你的 Claude 用量，分得越多用得越快。</p>
    </section>
  );
}
