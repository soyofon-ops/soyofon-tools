import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LOCK_KEYS } from '../../shared/keys';
import type { AppState, ClockSettings, TrackSettings } from '../../shared/types';
import { Icon } from '../ui/Icon';
import { Row, Segments, Switch, THEMES } from '../ui/controls';
import '../ui/ui.css';
import './panel.css';

function Panel() {
  const [app, setApp] = useState<AppState | null>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    void window.api.getState().then(setApp);
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') window.api.panel.close(); };
    window.addEventListener('keydown', key);
    const off = window.api.onState(setApp);
    return () => { off(); window.removeEventListener('keydown', key); };
  }, []);
  useLayoutEffect(() => { if (box.current) window.api.panel.height(Math.ceil(box.current.getBoundingClientRect().height)); });
  if (!app) return null;
  const c = app.clock;
  const t = app.track;
  const setTrack = (patch: Partial<TrackSettings>) => window.api.send({ type: 'track.set', patch });
  const set = (patch: Partial<ClockSettings>) => window.api.send({ type: 'clock.set', patch });
  return (
    <main ref={box}>
      {app.update.found && <button className="new" onClick={() => window.api.send({ type: 'settings.open', page: 'update' })}>有新版 {app.update.found.version}<span>看改了什麼</span></button>}
      {app.tools.clock && <>
      <div className="tool">
        <div className="badge"><Icon name="clock" size={24} /></div>
        <div className="grow"><h1>時鐘</h1><p>{!c.visible ? '已隱藏' : c.locked ? '顯示中，已鎖定' : '顯示中'}</p></div>
        <Switch label="顯示時鐘" on={c.visible} onChange={(visible) => set({ visible })} />
      </div>
      <Segments label="時鐘主題" value={c.theme} options={THEMES} onChange={(theme) => set({ theme })} />
      <div>
        <Row icon={<Icon name="pin" />} label="永遠置頂" on={c.pinned} onChange={(pinned) => set({ pinned })} />
        <Row icon={<Icon name="locked" />} label="鎖定" note={app.shortcutsTaken.includes(LOCK_KEYS) ? '滑鼠會穿透時鐘' : `滑鼠會穿透時鐘（${LOCK_KEYS}）`} on={c.locked} onChange={(locked) => set({ locked })} />
      </div>
      </>}
      {app.tools.secretary && <>
      <div className="tool">
        <div className="badge"><Icon name="person" size={24} /></div>
        <div className="grow"><h1>{app.helper.name}</h1><p>{app.helper.busy ? '正在做事' : app.secretary.visible ? app.secretary.through ? '顯示中，滑鼠穿透' : '顯示中' : '已隱藏'}</p></div>
        <button className="line" onClick={() => window.api.send({ type: 'secretary.talk' })}>說話</button>
        <Switch label={`顯示${app.helper.name}`} on={app.secretary.visible} onChange={(visible) => window.api.send({ type: 'secretary.set', patch: { visible } })} />
      </div>
      {app.secretary.visible && <div>
        <Row icon={<Icon name="locked" />} label="固定位置" note="拖不動，但還是點得到" on={app.secretary.locked} onChange={(locked) => window.api.send({ type: 'secretary.set', patch: { locked } })} />
        <Row icon={<Icon name="through" />} label="滑鼠穿透" note="點得到後面的東西" on={app.secretary.through} onChange={(through) => window.api.send({ type: 'secretary.set', patch: { through } })} />
      </div>}
      </>}
      {app.tools.ff14 && <>
      <div className="tool">
        <div className="badge"><Icon name="plan" size={24} /></div>
        <div className="grow"><h1>FF14</h1><p>{app.plan.job}，{app.plan.name}</p></div>
        {app.trackOffered && <Switch label="顯示浮動軸" on={t.visible} onChange={(visible) => setTrack({ visible })} />}
      </div>
      {t.visible && <>
        <Segments label="浮動軸怎麼播" value={t.mode} options={[{ id: 'plan', name: '照著打' }, { id: 'practice', name: '練習' }, { id: 'free', name: '只看 GCD' }]} onChange={(mode) => setTrack({ mode })} />
        <Row icon={<Icon name="eye" />} label="GCD 監控" note="慢了就警告，只看螢幕畫面" on={app.monitor.on} onChange={(on) => window.api.send({ type: 'monitor.set', patch: { on } })} />
        <Row icon={<Icon name="locked" />} label="鎖定浮動軸" note="滑鼠會穿透，用快捷鍵操作" on={t.locked} onChange={(locked) => setTrack({ locked })} />
      </>}
      <div className="pair"><button className="line" onClick={() => window.api.send({ type: 'rotation.open' })}>排軸器</button><button className="line" onClick={() => window.api.send({ type: 'mitigation.open' })}>減傷軸</button></div>
      </>}
      {!app.tools.clock && !app.tools.secretary && !app.tools.ff14 && <button className="line" onClick={() => window.api.send({ type: 'settings.open', page: 'tools' })}>選要用的小工具</button>}
      <footer>
        <button onClick={() => window.api.send({ type: 'settings.open' })}><Icon name="sliders" />設定</button>
        <button className="quiet" onClick={() => window.api.send({ type: 'quit' })}><Icon name="power" />結束</button>
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Panel />);
