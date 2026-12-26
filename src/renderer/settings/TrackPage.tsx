import { useEffect, useState } from 'react';
import { keyName, shortcutOf } from '../../shared/keys';
import type { AppState, TrackKey, TrackSettings } from '../../shared/types';
import { Row, Segments } from '../ui/controls';

const set = (patch: Partial<TrackSettings>) => window.api.send({ type: 'track.set', patch });

const KEYS: { id: TrackKey; name: string; note: string }[] = [
  { id: 'toggle', name: '開始或暫停', note: '從倒數開始，再按一次就停住' },
  { id: 'align', name: '對齊', note: '慢了的時候，在按下 GCD 的同時按，軸會接到那一個 GCD' },
  { id: 'back', name: '退一個 GCD', note: '漏打一個 GCD 時用' },
  { id: 'restart', name: '從頭開始', note: '回到倒數並馬上開始' },
];

function Shortcut({ id, name, note, track, taken }: { id: TrackKey; name: string; note: string; track: TrackSettings; taken: string[] }) {
  const [typing, setTyping] = useState(false);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (!typing) return;
    window.api.send({ type: 'keys.pause', value: true });
    const key = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') { setProblem(''); setTyping(false); return; }
      const s = shortcutOf(e);
      if (!s) return;
      if ('problem' in s) { setProblem(s.problem); return; }
      const other = KEYS.find((k) => k.id !== id && track.keys[k.id] === s.keys);
      if (other || ['Control+Alt+L', 'Control+Alt+R'].includes(s.keys)) { setProblem(`${keyName(s.keys)} 已經用在「${other?.name ?? (s.keys.endsWith('L') ? '鎖定' : '錄製')}」`); return; }
      setProblem('');
      set({ keys: { ...track.keys, [id]: s.keys } });
      setTyping(false);
    };
    const stop = () => setTyping(false);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', stop);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('blur', stop); window.api.send({ type: 'keys.pause', value: false }); };
  }, [typing, id, track.keys]);
  const used = taken.includes(keyName(track.keys[id]));
  return (
    <div className="row">
      <div className="grow">{name}<small className={problem || used ? 'bad' : ''}>{problem || (used ? '這組鍵被別的程式用掉了，請換一組' : note)}</small></div>
      <button className="line key" aria-label={`${name}的快捷鍵，現在是 ${keyName(track.keys[id])}`} onClick={() => { setProblem(''); setTyping(!typing); }}>{typing ? '按下新的鍵…' : keyName(track.keys[id])}</button>
    </div>
  );
}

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
        <p className="hint">浮動軸打開時，遊戲在前景也按得到。鎖定所有浮動視窗是 Ctrl+Alt+L。</p>
        {KEYS.map((k) => <Shortcut key={k.id} {...k} track={t} taken={app.shortcutsTaken} />)}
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
