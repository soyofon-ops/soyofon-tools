import { useEffect } from 'react';
import type { Desk, Effort, Model, Persona } from '../../shared/secretary';
import { STYLES } from '../../shared/secretary';
import { outline } from '../../shared/bubble-layout';
import type { AppState, BubbleStyle, FigureWindow } from '../../shared/types';
import { Row, Segments } from '../ui/controls';
import { Shortcut } from './Shortcut';
import { UsageSection } from './Usage';
import { useDesk, useDraft } from './useDesk';

const act = window.api.desk.do;
const set = (patch: Partial<FigureWindow>) => window.api.send({ type: 'secretary.set', patch });
const persona = (patch: Partial<Persona>) => act({ type: 'persona', patch });
export const MODEL_NAMES: { id: Model; name: string }[] = [{ id: 'auto', name: '照帳號預設' }, { id: 'haiku', name: 'Haiku' }, { id: 'sonnet', name: 'Sonnet' }, { id: 'opus', name: 'Opus' }, { id: 'fable', name: 'Fable' }];
export const EFFORT_NAMES: { id: Effort; name: string }[] = [{ id: 'auto', name: '照模型預設' }, { id: 'low', name: '低' }, { id: 'medium', name: '中' }, { id: 'high', name: '高' }, { id: 'xhigh', name: '很高' }, { id: 'max', name: '最高' }];
export const EFFORT_NOTES: Record<Effort, string> = { auto: '用模型原本的程度，新的模型是「中」', low: '回得快、省用量，適合閒聊和小事', medium: '快慢和仔細程度都適中', high: '想得比較仔細，適合要查證的事', xhigh: '想得更深，比較慢也更耗用量', max: '最慢也最耗用量，留給難題用' };
export const FABLE_NOTE = 'Fable 最聰明，也最耗用量。Max 方案每週額度最多一半能用在它；超過以後，或是 Pro 方案，會改扣要另外付費的用量點數，而且不會先問你。';

const BUBBLES: { id: BubbleStyle; name: string }[] = [{ id: 'glass', name: '透光氣泡' }, { id: 'game', name: '遊戲選項' }];
const Sample = ({ style }: { style: BubbleStyle }) => (
  <svg className={`sample of-${style}`} width="210" height="104" viewBox="-6 -8 210 104">
    <path className="shape" d={outline(style, 150, 38, 40)} />
    <path className="line" d="M16 14H104M16 25H76" />
    {[0, 1].map((i) => (style === 'glass' ? <rect key={i} className="bar" x="22" y={50 + i * 23} width="128" height="18" rx="8" /> : <path key={i} className="bar" d={`M${20 + i * 8} ${50 + i * 23}h132l-6 18h-132z`} />))}
    {[0, 1].map((i) => <path key={i} className="line" d={`M${38 + (style === 'game' ? i * 8 : 0)} ${59 + i * 23}h52`} />)}
  </svg>
);

function Connection({ desk }: { desk: Desk }) {
  const l = desk.link;
  const win = navigator.userAgent.includes('Windows');
  const install = win ? 'irm https://claude.ai/install.ps1 | iex' : 'curl -fsSL https://claude.ai/install.sh | bash';
  return (
    <section>
      <div className="linked" data-state={l.state}>
        <span className="dot" />
        <div className="grow">
          <b>{l.state === 'ready' ? '已連上' : l.state === 'missing' ? '找不到 Claude Code' : l.state === 'signedout' ? 'Claude Code 還沒登入' : l.state === 'problem' ? '連線有問題' : '正在確認'}</b>
          <small>{l.state === 'ready' ? `${l.account}，用這台電腦上的 Claude Code。` : l.state === 'missing' ? '秘書用這台電腦上的 Claude Code 說話，要先安裝。' : l.state === 'signedout' ? '登入在 Claude Code 自己的視窗完成，這個程式看不到你的密碼。' : l.state === 'problem' ? l.note : '看看 Claude Code 在不在、登入了沒。'}</small>
        </div>
        {l.state === 'signedout' && <button className="line" onClick={() => act({ type: 'link.login' })}>登入</button>}
        {l.state !== 'checking' && <button className="line soft" onClick={() => act({ type: 'link.check' })}>重新檢查</button>}
      </div>
      {l.state === 'missing' && (
        <ol className="steps">
          <li>打開{win ? ' PowerShell' : '終端機'}，貼上這行並按 Enter：<div className="copy"><code>{install}</code><button className="line soft" onClick={() => void navigator.clipboard.writeText(install)}>複製</button></div></li>
          <li>裝好後按「重新檢查」，再按「登入」。</li>
          <li>已經裝過卻找不到，就<button className="inline" onClick={() => act({ type: 'link.pick' })}>自己選執行檔</button>。</li>
        </ol>
      )}
      <p className="hint after">用量算在你的 Claude 方案裡。這是給你自己用的連線方式，請不要把這個程式連同你的登入借給別人用。</p>
    </section>
  );
}

/** Who she is and how she speaks. */
export function RolePage({ app }: { app: AppState }) {
  const desk = useDesk();
  const p = desk?.settings.persona;
  const [name, setName, nameDone] = useDraft(p?.name ?? '', (v) => persona({ name: v }));
  const [callMe, setCallMe, callDone] = useDraft(p?.callMe ?? '', (v) => persona({ callMe: v }));
  const [style, setStyle, styleDone] = useDraft(p?.style ?? '', (v) => persona({ style: v }));
  if (!desk || !p) return null;
  const w = app.secretary;
  return (
    <>
      <section>
        <h2>角色</h2>
        <div className="fields">
          <label style={{ flex: 1 }}>名稱<input type="text" maxLength={20} value={name} placeholder="秘書" onChange={(e) => setName(e.target.value)} onBlur={nameDone} /></label>
          <label style={{ flex: 1 }}>怎麼叫你<input type="text" maxLength={20} value={callMe} placeholder="例如：主人、老闆、你的名字" onChange={(e) => setCallMe(e.target.value)} onBlur={callDone} /></label>
        </div>
        <h3>語氣</h3>
        <div className="chips" role="group" aria-label="語氣範本">{STYLES.map((s) => <button key={s.name} aria-pressed={style.trim() === s.text} onClick={() => { styleDone(); setStyle(s.text); }}>{s.name}</button>)}</div>
        <label className="long"><span className="sr">語氣與個性</span><textarea rows={5} maxLength={2000} value={style} onChange={(e) => setStyle(e.target.value)} onBlur={styleDone} /></label>
        <p className="hint after">點上面的範本再改，或直接寫：個性、口頭禪、不想聽到的話。下一句話就生效。點角色時的招呼也會跟著換；自己寫的個性由 Claude 想一次，會用到一點用量。</p>
      </section>
      <section>
        <h2>直接說話</h2>
        <Row label="點角色就能說話" note="氣泡下面會出現輸入框，按 Enter 送出後會收起來。點兩下是打開對話視窗" on={w.tap} onChange={(tap) => set({ tap })} />
        <Shortcut name="快捷鍵" note="在哪個視窗都能按，再按一次就收起來" keys={w.key} app={app} onChange={(key) => set({ key })} />
      </section>
      <section>
        <h2>對話氣泡</h2>
        <div className="themes bubbles">{BUBBLES.map((b) => <button key={b.id} aria-pressed={w.bubble === b.id} onClick={() => set({ bubble: b.id })}><span aria-hidden="true"><Sample style={b.id} /></span>{b.name}</button>)}</div>
        <p className="hint after">桌面上的氣泡和對話視窗會一起換。需要你決定時，秘書會列出選項讓你點，也能自己說。</p>
      </section>
    </>
  );
}

export function LinkPage() {
  const desk = useDesk();
  useEffect(() => { act({ type: 'link.check' }); }, []);
  if (!desk) return null;
  return (
    <>
      <Connection desk={desk} />
      <UsageSection desk={desk} />
      <section>
        <h2>回答</h2>
        <p className="hint">子機器人沒有另外指定時，也用這裡的模型和投入程度。</p>
        <div className="row"><div className="grow">模型</div><div className="pick wide"><Segments label="模型" value={desk.settings.model} options={MODEL_NAMES} onChange={(model) => act({ type: 'set', patch: { model } })} /></div></div>
        {desk.settings.model === 'fable' && <p className="hint under model">{FABLE_NOTE}</p>}
        <div className="row"><div className="grow">投入程度<small>{EFFORT_NOTES[desk.settings.effort]}</small></div><div className="pick wide"><Segments label="投入程度" value={desk.settings.effort} options={EFFORT_NAMES} onChange={(effort) => act({ type: 'set', patch: { effort } })} /></div></div>
        <Row label="秘書也能自己上網查" note="關著時，要查資料的事會交給能上網的子機器人" on={desk.settings.web} onChange={(web) => act({ type: 'set', patch: { web } })} />
      </section>
    </>
  );
}

export function FigureWindowPage({ app }: { app: AppState }) {
  const w = app.secretary;
  return (
    <>
      <section>
        <Row label="固定位置" note="拖不動、不能縮放，但還是點得到" on={w.locked} onChange={(locked) => set({ locked })} />
        <Row label="滑鼠穿透" note="點得到後面的東西。發問時的選項還是可以點" on={w.through} onChange={(through) => set({ through })} />
        <Row label="永遠置頂" on={w.pinned} onChange={(pinned) => set({ pinned })} />
        <Row label="把說的話顯示在角色旁邊" note="關掉後只有發問時才會出現" on={w.words} onChange={(words) => set({ words })} />
        <Row label="提醒時響一聲" note="關掉後，時間到只會跳出氣泡或系統通知" on={w.chime} onChange={(chime) => set({ chime })} />
        <Row label="子機器人做事時顯示飛碟" note="幾個在做事就飛幾台，做完就離開" on={w.ufos} onChange={(ufos) => set({ ufos })} />
        <div className="slider"><label htmlFor="sec-op"><span>不透明度</span><span>{w.opacity}%</span></label><input id="sec-op" type="range" min="30" max="100" step="5" value={w.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} /></div>
        <div className="row"><div className="grow">重設位置與大小<small>找不到時，移回主螢幕右下角</small></div><button className="line" onClick={() => window.api.send({ type: 'secretary.reset' })}>重設</button></div>
      </section>
    </>
  );
}
