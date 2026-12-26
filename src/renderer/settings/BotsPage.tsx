import { useEffect, useRef, useState } from 'react';
import { MAX_BOTS, type Ability, type Bot } from '../../shared/secretary';
import { Icon } from '../ui/Icon';
import { Row, Segments, Switch } from '../ui/controls';
import { MODEL_NAMES } from './SecretaryPage';
import { useDesk, useDraft } from './useDesk';

const act = window.api.desk.do;
const ABILITIES: { id: Ability; name: string }[] = [{ id: 'think', name: '只靠想' }, { id: 'web', name: '上網查' }];
const NOTES: Record<Ability, string> = { think: '寫作、整理、比較、挑錯，不碰外面的東西。', web: '可以搜尋和讀網頁，會附上來源。' };

function Card({ b, open, toggle, same }: { b: Bot; open: boolean; toggle: () => void; same: boolean }) {
  const set = (patch: Partial<Omit<Bot, 'id' | 'folder'>>) => act({ type: 'bot.set', id: b.id, patch });
  const [name, setName, nameDone] = useDraft(b.name, (v) => set({ name: v }));
  const [skill, setSkill, skillDone] = useDraft(b.skill, (v) => set({ skill: v }));
  const [style, setStyle, styleDone] = useDraft(b.style, (v) => set({ style: v }));
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!open) setSure(false); }, [open]);
  const problem = !b.name.trim() ? '還沒取名字，秘書找不到它' : same ? '名字和別的子機器人一樣，請改一個' : '';
  return (
    <li className="card" data-off={!b.on || undefined}>
      <div className="cardhead">
        <button className="open" aria-expanded={open} onClick={toggle}><b>{b.name || '（沒有名字）'}</b><small className={problem ? 'bad' : ''}>{problem || `${b.folder ? `只做「${b.folder.split(/[\\/]/).filter(Boolean).at(-1) ?? b.folder}」。` : ''}${b.skill || '還沒寫專長'}`}</small></button>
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
          <div className="row"><div className="grow">工作目錄<small className="path">{b.folder ?? '選了以後，它只做那個目錄裡的工作'}</small></div>
            <button className="line" onClick={() => act({ type: 'bot.folder', id: b.id })}>{b.folder ? '換一個' : '選工作目錄'}</button>
            {b.folder && <button className="line soft" onClick={() => act({ type: 'bot.folder', id: b.id, clear: true })}>移除</button>}</div>
          {b.folder ? <>
            <Row label="可以修改檔案" note={b.write ? '會直接改你的檔案，沒有復原，重要的目錄先備份' : '現在只能讀，要改的地方會寫在報告裡'} on={b.write} onChange={(write) => set({ write })} />
            <p className="hint">目錄外的工作它不會做，也不能上網，免得檔案內容流出去。</p>
          </> : <div className="row"><div className="grow">能做什麼<small>{NOTES[b.ability]}</small></div><div className="pick"><Segments label="能做什麼" value={b.ability} options={ABILITIES} onChange={(ability) => set({ ability })} /></div></div>}
          <div className="row"><div className="grow">模型</div><div className="pick wide"><Segments label="模型" value={b.model} options={MODEL_NAMES.map((m) => (m.id === 'auto' ? { ...m, name: '和秘書一樣' } : m))} onChange={(model) => set({ model })} /></div></div>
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
  if (!desk || !bots) return null;
  return (
    <section>
      <p className="hint">你只要對秘書交代工作，秘書會照專長分給它們同時做，再把報告彙整給你。也可以直接點名，例如「請{bots[0]?.name || '小研'}查一下」。</p>
      <ul className="cards">{bots.map((b) => <Card key={b.id} b={b} same={bots.some((x) => x.id !== b.id && x.name.trim() === b.name.trim())} open={open === b.id} toggle={() => setOpen(open === b.id ? null : b.id)} />)}</ul>
      <button className="line add" disabled={bots.length >= MAX_BOTS} onClick={() => act({ type: 'bot.add' })}><Icon name="plus" />{bots.length >= MAX_BOTS ? `最多 ${MAX_BOTS} 個` : '新增子機器人'}</button>
      <p className="hint after">最多 4 個同時做，其他的排隊。每個子機器人都會用到你的 Claude 用量，分得越多用得越快。</p>
    </section>
  );
}
