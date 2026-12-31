import { useState } from 'react';
import type { AppState, ToolId } from '../../shared/types';
import { Icon } from '../ui/Icon';
import { useRuns } from './useDesk';

const turn = (id: ToolId, on: boolean) => window.api.send({ type: 'tool.set', id, on });

/** Which tools are used at all. */
export function ToolsPage({ app }: { app: AppState }) {
  const runs = useRuns();
  const [asking, setAsking] = useState(false);
  const { name, busy } = app.helper;
  // turning her off stops whoever is at work, so that is asked first
  const atWork = [...new Set([...(busy ? [name] : []), ...runs.filter((r) => r.state === 'waiting' || r.state === 'working').map((r) => r.name)])];
  const list: { id: ToolId; name: string; icon: 'clock' | 'person' | 'plan'; what: string; now: string }[] = [
    { id: 'clock', name: '時鐘', icon: 'clock', what: '浮在桌面上的時鐘，可以加上遊戲時間', now: app.clock.visible ? '顯示中' : '已隱藏' },
    { id: 'secretary', name, icon: 'person', what: 'Live2D 角色、對話、子機器人和排程。關著時排程不會執行', now: atWork.length ? '正在做事' : app.secretary.visible ? '顯示中' : '已隱藏' },
    { id: 'ff14', name: 'FF14', icon: 'plan', what: app.trackOffered ? '排軸器、減傷軸、浮動軸和 GCD 監控' : '排軸器和減傷軸', now: '已開啟' },
  ];
  return (
    <section>
      <p className="hint">勾選要用的小工具。沒勾的不會執行，也不會出現在左邊和系統匣；設定和資料都會留著。</p>
      <ul className="pickers">
        {list.map((t) => {
          const on = app.tools[t.id];
          return (
            <li key={t.id} data-off={!on || undefined}>
              <label>
                <input type="checkbox" aria-label={t.name} checked={on} onChange={() => { if (t.id === 'secretary' && on && atWork.length) setAsking(true); else turn(t.id, !on); }} />
                <span className="box">{on && <Icon name="check" size={18} />}</span>
                <span className="badge"><Icon name={t.icon} size={24} /></span>
                <span className="grow"><b>{t.name}</b><small>{t.what}</small></span>
                <span className="now">{on ? t.now : '已關閉'}</span>
              </label>
              {t.id === 'secretary' && on && asking && atWork.length > 0 && (
                <div className="asksure" role="alert">
                  <span className="grow">{atWork.join('、')}正在做事，現在關掉會停下來。</span>
                  <button className="line soft" onClick={() => setAsking(false)}>先不關</button>
                  <button className="line danger" onClick={() => { setAsking(false); turn('secretary', false); }}>停下來並關掉</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
