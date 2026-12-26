import { useEffect, useState } from 'react';
import type { MonitorView } from '../../shared/monitor';
import type { AppState, MonitorSettings } from '../../shared/types';
import { Icon } from '../ui/Icon';
import { Row } from '../ui/controls';
import { Live } from './Live';

const set = (patch: Partial<MonitorSettings>) => window.api.send({ type: 'monitor.set', patch });

export function MonitorPage({ app }: { app: AppState }) {
  const m = app.monitor;
  const [view, setView] = useState<MonitorView | null>(null);
  useEffect(() => { void window.api.getMonitor().then(setView); return window.api.onMonitor(setView); }, []);
  const s = view?.stats;
  const gcd = view?.lastGcd ?? 2.5;
  return (
    <>
      <section>
        <Row label="監控 GCD" note={m.on && !app.track.visible ? '浮動軸打開時才會開始看' : '慢了就在浮動軸上警告。只看螢幕畫面，不讀取遊戲程式'} on={m.on} onChange={(on) => set({ on })} />
        <div className="score">
          <div className="grow">{s?.slow ? `這場慢了 ${s.slow} 次，共 ${s.lost.toFixed(1)} 秒，約少打 ${(s.lost / gcd).toFixed(1)} 個 GCD` : s?.count ? `打了 ${s.count} 個 GCD，還沒有慢過` : '這場還沒有開始'}</div>
          <button className="line" onClick={() => window.api.send({ type: 'monitor.clear' })}>歸零</button>
        </div>
      </section>
      <section>
        <h2>看哪一格</h2>
        <p className="hint">框住快捷列上一格會轉 GCD 的技能，就知道 GCD 好了沒、你按了沒。圖示變暗時（詠唱中、距離太遠）不會算你慢。</p>
        <div className="buttons">
          <button onClick={() => window.api.send({ type: 'region.pick' })}>{app.region ? '重新框選' : '框選圖示'}</button>
          {app.region && !(m.on && app.track.visible) && <button onClick={() => window.api.send({ type: 'watch.set', value: !app.watching })}>{app.watching ? '關掉畫面' : '看框得對不對'}</button>}
        </div>
        <Live app={app} />
      </section>
      <section>
        <h2>慢了怎麼警告</h2>
        <div className="row"><div className="grow">晚多久算慢</div>
          <div className="step"><button aria-label="少 0.05 秒" disabled={m.tolerance <= 0.05} onClick={() => set({ tolerance: m.tolerance - 0.05 })}><Icon name="minus" size={16} /></button><span>{m.tolerance.toFixed(2)} 秒</span><button aria-label="多 0.05 秒" disabled={m.tolerance >= 1} onClick={() => set({ tolerance: m.tolerance + 0.05 })}><Icon name="plus" size={16} /></button></div></div>
        <div className="columns">
          <div><Row label="紅底" on={m.red} onChange={(red) => set({ red })} /><Row label="震動" on={m.shake} onChange={(shake) => set({ shake })} /></div>
          <div><Row label="提示音" on={m.sound} onChange={(sound) => set({ sound })} /><Row label="軸等我按" note="滾到框裡就停住，按下才繼續" on={m.follow} onChange={(follow) => set({ follow })} /></div>
        </div>
        <p className="hint after">超過 5 秒沒按會當作停手，不警告也不計算。排軸時標成「打不到王」的時段也一樣。</p>
      </section>
    </>
  );
}
