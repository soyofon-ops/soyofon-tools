import { LOCK_KEYS } from '../../shared/keys';
import type { AppState, TrackSettings } from '../../shared/types';
import { Row, Segments } from '../ui/controls';
import { Shortcut, TRACK_KEYS } from './Shortcut';

const set = (patch: Partial<TrackSettings>) => window.api.send({ type: 'track.set', patch });

export function TrackPage({ app }: { app: AppState }) {
  const t = app.track;
  return (
    <>
      <section>
        <h2>正在用</h2>
        <p className="hint">{app.plan.job}，{app.plan.name}</p>
        <p className="notice">遊戲要設成<b>無邊框視窗</b>，獨占全螢幕會把浮動軸蓋住。SE 禁止所有第三方工具，在副本裡開浮動軸有被處分的風險，要不要開由你決定；所以它每次都要自己打開，不會跟著程式啟動。</p>
      </section>
      <section>
        <h2>播放</h2>
        <div className="row"><div className="grow">怎麼播<small>照著打：整份軸播一次。練習：一直重播循環那一段。只看 GCD：不照軸，只顯示 GCD 什麼時候好，要開監控</small></div><div className="pick"><Segments label="怎麼播" value={t.mode} options={[{ id: 'plan', name: '照著打' }, { id: 'practice', name: '練習' }, { id: 'free', name: '只看 GCD' }]} onChange={(mode) => set({ mode })} /></div></div>
        <div className="columns">
          <div className="slider"><label htmlFor="lead"><span>開始前倒數</span><span>{t.lead ? `${t.lead} 秒` : '不倒數'}</span></label><input id="lead" type="range" min="0" max="30" step="1" value={t.lead} onChange={(e) => set({ lead: Number(e.target.value) })} /></div>
          <div className="slider"><label htmlFor="speed"><span>流速</span><span>{t.speed.toFixed(1)}</span></label><input id="speed" type="range" min="0.5" max="2" step="0.1" value={t.speed} onChange={(e) => set({ speed: Number(e.target.value) })} /></div>
        </div>
      </section>
      <section>
        <h2>快捷鍵</h2>
        <p className="hint">浮動軸打開時，遊戲在前景也按得到。鎖定所有浮動視窗是 {LOCK_KEYS}。</p>
        {TRACK_KEYS.map((k) => <Shortcut key={k.id} name={k.name} note={k.note} keys={t.keys[k.id]} app={app} onChange={(keys) => set({ keys: { ...t.keys, [k.id]: keys } })} />)}
      </section>
      <section>
        <h2>外觀</h2>
        <div className="columns">
          <div>
            <Row label="鎖定" note="滑鼠會穿透浮動軸" on={t.locked} onChange={(locked) => set({ locked })} />
            <Row label="深色文字" note="畫面很亮的場地用" on={t.darkText} onChange={(darkText) => set({ darkText })} />
          </div>
          <div>
            <div className="slider"><label htmlFor="track-op"><span>不透明度</span><span>{t.opacity}%</span></label><input id="track-op" type="range" min="30" max="100" step="5" value={t.opacity} onChange={(e) => set({ opacity: Number(e.target.value) })} /></div>
            <div className="row"><div className="grow">重設位置與大小</div><button className="line" onClick={() => window.api.send({ type: 'track.reset' })}>重設</button></div>
          </div>
        </div>
      </section>
    </>
  );
}
