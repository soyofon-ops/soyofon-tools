import { useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { LOCK_KEYS, TRAY } from '../../shared/keys';
import { FF14, gameMinutes, hhmm, setGameTo, setRate } from '../../shared/game-time';
import type { AppState, ClockSettings, Command, SettingsPage, ToolId } from '../../shared/types';
import { Clock } from '../clock/Clock';
import { useNow } from '../clock/useNow';
import '../fonts';
import { Icon } from '../ui/Icon';
import { Row, Switch, THEMES } from '../ui/controls';
import '../ui/ui.css';
import { RecordPage } from './RecordPage';
import { useDesk } from './useDesk';
import { BotsPage } from './BotsPage';
import { PlansPage } from './PlansPage';
import { ExtrasPage } from './ExtrasPage';
import { FigurePage } from './FigurePage';
import { MonitorPage } from './MonitorPage';
import { FigureWindowPage, LinkPage, RolePage } from './SecretaryPage';
import { ToolsPage } from './ToolsPage';
import { TrackPage } from './TrackPage';
import { UpdatePage } from './UpdatePage';
import { Sky } from './Sky';
import './settings.css';

const send = (c: Command) => window.api.send(c);
const set = (patch: Partial<ClockSettings>) => send({ type: 'clock.set', patch });

const Group = ({ title, children }: { title: string; children: ReactNode }) => <section><h2>{title}</h2>{children}</section>;

function General({ app }: { app: AppState }) {
  return (
    <>
      <Group title="啟動">
        <Row label="登入時自動開啟" note="之後如果搬動程式的資料夾，要關掉再打開一次" on={app.openAtLogin} onChange={(openAtLogin) => send({ type: 'app.set', patch: { openAtLogin } })} />
      </Group>
      <Group title="所有浮動視窗">
        <Row label="全螢幕時自動隱藏" note={app.fullscreenProblem ?? '看影片或玩無邊框視窗的遊戲時，時鐘和秘書會收起來'} disabled={!!app.fullscreenProblem} on={app.hideInFullscreen} onChange={(hideInFullscreen) => send({ type: 'app.set', patch: { hideInFullscreen } })} />
        <div className="row"><div className="grow">一次全部穿透或恢復<small className={app.shortcutsTaken.includes(LOCK_KEYS) ? 'bad' : ''}>{app.shortcutsTaken.includes(LOCK_KEYS) ? `這組鍵被別的程式用掉了，請改用${TRAY}` : '滑鼠會穿過時鐘、秘書和浮動軸'}</small></div><span className="keycap">{LOCK_KEYS}</span></div>
      </Group>
    </>
  );
}

function GameClockSettings({ c, now }: { c: ClockSettings; now: Date }) {
  const [time, setTime] = useState('');
  const [rate, setRateText] = useState<string | null>(null);
  const isFF14 = c.game.rate === FF14.rate && c.game.offset === FF14.offset;
  const useRate = () => {
    const n = Number(rate);
    if (rate !== null && rate.trim() !== '' && Number.isFinite(n)) set({ game: setRate(Date.now(), c.game, Math.min(1440, Math.max(0, n))) });
    setRateText(null);
  };
  return (
    <Group title="遊戲時鐘">
      <p className="hint">現在是 {hhmm(gameMinutes(now.getTime(), c.game))}{isFF14 ? '，照 FF14 的時間走，不用對時。' : '。'}</p>
      <div className="fields">
        <label style={{ width: 130 }}>名稱（最多 4 字）<input type="text" value={c.game.name} maxLength={4} onChange={(e) => set({ game: { ...c.game, name: e.target.value } })} /></label>
        <label style={{ width: 190 }}>現實 1 分鐘等於遊戲幾分鐘<input type="number" min="0" max="1440" step="any" value={rate ?? Number(c.game.rate.toFixed(3))} onChange={(e) => setRateText(e.target.value)} onBlur={useRate} onKeyDown={(e) => { if (e.key === 'Enter') useRate(); }} /></label>
        <label style={{ flex: 1, minWidth: 130 }}>遊戲裡現在幾點<input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <button className="line" disabled={!time} onClick={() => { const [h, m] = time.split(':').map(Number); set({ game: setGameTo(now.getTime(), c.game, h! * 60 + m!) }); setTime(''); }}>對時</button>
        {!isFF14 && <button className="line" onClick={() => set({ game: FF14 })}>改回 FF14</button>}
      </div>
    </Group>
  );
}

function ClockPage({ app }: { app: AppState }) {
  const now = useNow();
  const c = app.clock;
  const day = c.darkText && c.theme !== 'wing';
  return (
    <>
      <div className="preview"><Sky day={day} /><div style={{ opacity: c.opacity / 100, position: 'relative' }}><Clock settings={c} width={c.theme === 'light' ? 460 : 470} mode="full" now={now} label="預覽" /></div></div>
      <Group title="主題">
        <div className="themes">
          {THEMES.map((t) => (
            <button key={t.id} aria-pressed={c.theme === t.id} onClick={() => set({ theme: t.id })}>
              <span aria-hidden="true"><Clock settings={{ ...c, theme: t.id, darkText: false, date: false, gameTime: false }} width={150} mode="min" now={now} /></span>{t.name}
            </button>
          ))}
        </div>
      </Group>
      <div className="columns">
        <Group title="顯示內容">
          <Row label="秒數" on={c.seconds} onChange={(seconds) => set({ seconds })} />
          <Row label="日期與星期" on={c.date} onChange={(date) => set({ date })} />
        </Group>
        <Group title="顏色">
          <Row label="深色文字" note="淺色桌布用，適用於光帶、晶劍" on={c.darkText} onChange={(darkText) => set({ darkText })} />
          <div className="slider"><label htmlFor="op"><span>不透明度</span><span>{c.opacity}%</span></label><input id="op" type="range" min="30" max="100" step="5" value={c.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} /></div>
        </Group>
      </div>
    </>
  );
}

function ClockGamePage({ app }: { app: AppState }) {
  const now = useNow();
  const c = app.clock;
  return (
    <>
      <section><Row label="在時鐘上顯示遊戲時間" note="遊戲世界裡的時鐘" on={c.gameTime} onChange={(gameTime) => set({ gameTime })} /></section>
      {c.gameTime && <GameClockSettings c={c} now={now} />}
    </>
  );
}

function ClockWindowPage({ app }: { app: AppState }) {
  const c = app.clock;
  return (
    <section>
      <Row label="永遠置頂" on={c.pinned} onChange={(pinned) => set({ pinned })} />
      <Row label="鎖定" note={`滑鼠會穿透時鐘，從${TRAY}解鎖`} on={c.locked} onChange={(locked) => set({ locked })} />
      <div className="row"><div className="grow">重設位置與大小<small>找不到時鐘時，把它移回主螢幕中央</small></div><button className="line" onClick={() => send({ type: 'clock.reset' })}>重設</button></div>
    </section>
  );
}

type Tool = 'general' | 'tools' | ToolId;
/** Everything belongs to one tool, and each tool has its own pages. */
const TOOLS: { id: Tool; name: string; icon: 'home' | 'tools' | 'clock' | 'person' | 'plan'; pages: { id: SettingsPage; name: string }[] }[] = [
  { id: 'general', name: '一般', icon: 'home', pages: [{ id: 'general', name: '啟動與視窗' }, { id: 'update', name: '更新' }] },
  { id: 'tools', name: '小工具', icon: 'tools', pages: [{ id: 'tools', name: '小工具' }] },
  { id: 'clock', name: '時鐘', icon: 'clock', pages: [{ id: 'clock', name: '外觀' }, { id: 'clockGame', name: '遊戲時間' }, { id: 'clockWindow', name: '視窗' }] },
  { id: 'secretary', name: '秘書', icon: 'person', pages: [{ id: 'secretary', name: '角色與對話' }, { id: 'bots', name: '子機器人' }, { id: 'plans', name: '排程' }, { id: 'figure', name: 'Live2D 模型' }, { id: 'figureWindow', name: '視窗' }, { id: 'link', name: '連線' }, { id: 'extras', name: '擴充功能' }] },
  { id: 'ff14', name: 'FF14 排軸', icon: 'plan', pages: [{ id: 'track', name: '浮動軸' }, { id: 'monitor', name: 'GCD 監控' }, { id: 'record', name: '監控測試' }] },
];

function Body({ page, app }: { page: SettingsPage; app: AppState }) {
  switch (page) {
    case 'general': return <General app={app} />;
    case 'tools': return <ToolsPage app={app} />;
    case 'update': return <UpdatePage app={app} />;
    case 'clock': return <ClockPage app={app} />;
    case 'clockGame': return <ClockGamePage app={app} />;
    case 'clockWindow': return <ClockWindowPage app={app} />;
    case 'secretary': return <RolePage app={app} />;
    case 'bots': return <BotsPage />;
    case 'plans': return <PlansPage app={app} />;
    case 'figure': return <FigurePage app={app} />;
    case 'figureWindow': return <FigureWindowPage app={app} />;
    case 'link': return <LinkPage />;
    case 'extras': return <ExtrasPage />;
    case 'track': return <TrackPage app={app} />;
    case 'monitor': return <MonitorPage app={app} />;
    case 'record': return <RecordPage app={app} />;
  }
}

/** The name of the tool, whether it is on, and what one does with it most. */
function Head({ tool, app }: { tool: Tool; app: AppState }) {
  if (tool === 'general') return <header className="head"><h1>一般</h1><span className="onoff">版本 {app.version}</span></header>;
  if (tool === 'tools') { const n = Object.values(app.tools).filter(Boolean).length; return <header className="head alone"><h1>小工具</h1><span className="onoff">{n ? `開啟 ${n} 個` : '全部關閉'}</span></header>; }
  if (tool === 'clock') return <header className="head"><h1>時鐘</h1><span className="onoff">{app.clock.visible ? '顯示中' : '已隱藏'}<Switch label="顯示時鐘" on={app.clock.visible} onChange={(visible) => set({ visible })} /></span></header>;
  if (tool === 'secretary') return (
    <header className="head"><h1>{app.helper.name}</h1><button className="line" onClick={() => send({ type: 'secretary.talk' })}>說話</button>
      <span className="onoff">{app.secretary.visible ? '顯示中' : '已隱藏'}<Switch label={`顯示${app.helper.name}`} on={app.secretary.visible} onChange={(visible) => send({ type: 'secretary.set', patch: { visible } })} /></span></header>
  );
  return (
    <header className="head"><h1>FF14 排軸</h1><button className="line" onClick={() => send({ type: 'rotation.open' })}>打開排軸器</button><button className="line soft" onClick={() => send({ type: 'rotation.open', page: 'skills' })}>職業與技能</button>
      {app.trackOffered && <span className="onoff">{app.track.visible ? '浮動軸顯示中' : '浮動軸已隱藏'}<Switch label="顯示浮動軸" on={app.track.visible} onChange={(visible) => send({ type: 'track.set', patch: { visible } })} /></span>}</header>
  );
}

const used = (app: AppState, t: Tool) => t === 'general' || t === 'tools' || app.tools[t];
const toolOf = (page: SettingsPage) => TOOLS.find((t) => t.pages.some((p) => p.id === page))!;

function Settings() {
  const [app, setApp] = useState<AppState | null>(null);
  const [asked, setPage] = useState<SettingsPage>('clock');
  // each tool opens where it was left
  const [left, setLeft] = useState<Partial<Record<Tool, SettingsPage>>>({});
  const desk = useDesk();
  const go = (p: SettingsPage) => { setPage(p); setLeft((l) => ({ ...l, [toolOf(p).id]: p })); };
  useEffect(() => {
    void window.api.getState().then(setApp);
    const off = [window.api.onState(setApp), window.api.onPage(go)];
    return () => off.forEach((f) => f());
  }, []);
  // the page of a tool that is not used cannot be opened, and does not come up by itself once the tool is ticked
  const page = app && !used(app, toolOf(asked).id) ? 'tools' : asked;
  useEffect(() => { if (page !== asked) setPage(page); }, [page, asked]);
  if (!app) return null;
  const tool = toolOf(page);
  const unlinked = !!desk && ['missing', 'signedout', 'problem'].includes(desk.link.state);
  // the track over the game is only on Windows
  const pages = tool.id === 'ff14' && !app.trackOffered ? [] : tool.pages;
  return (
    <div className="layout">
      <nav aria-label="小工具">{TOOLS.filter((t) => used(app, t.id)).map((t) => <button key={t.id} aria-current={t.id === tool.id ? 'page' : undefined} data-last={t.id === 'tools' || undefined} onClick={() => go(left[t.id] ?? t.pages[0]!.id)}><Icon name={t.icon} />{t.id === 'secretary' ? app.helper.name : t.name}</button>)}</nav>
      <div className="tool">
        <Head tool={tool.id} app={app} />
        {pages.length > 1 && <div className="tabs" role="tablist" aria-label={tool.name}>{pages.map((p) => <button key={p.id} role="tab" aria-selected={p.id === page} onClick={() => go(p.id)}>{p.name}{p.id === 'link' && unlinked && <i title="還沒連上" />}{p.id === 'update' && app.update.found && <i title="有新版" />}</button>)}</div>}
        <main key={page}>{pages.length ? <Body page={page} app={app} /> : <p className="hint">浮動軸和 GCD 監控目前只有 Windows 版。</p>}</main>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Settings />);
