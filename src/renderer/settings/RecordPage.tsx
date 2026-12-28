import { useEffect, useState, type ReactNode } from 'react';
import type { AppState, CheckId, Command, Verdict } from '../../shared/types';
import { Live } from './Live';

const send = (c: Command) => window.api.send(c);

function Check({ id, title, app, children }: { id: CheckId; title: string; app: AppState; children: ReactNode }) {
  const v = app.checks[id];
  const pick = (x: Verdict) => send({ type: 'check.set', id, value: v === x ? null : x });
  return (
    <section>
      <header>
        <h2>{title}</h2>
        <div className="verdict" role="group" aria-label={`${title}的結果`}>
          <button aria-pressed={v === 'pass'} className="pass" onClick={() => pick('pass')}>通過</button>
          <button aria-pressed={v === 'fail'} className="fail" onClick={() => pick('fail')}>有問題</button>
        </div>
      </header>
      {children}
    </section>
  );
}

function Watcher({ app }: { app: AppState }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, []);
  const secs = app.recording ? Math.floor((Date.now() - app.recording.startedAt) / 1000) : 0;
  return (
    <>
      <ol>
        <li>按「框選圖示」，在遊戲快捷列上框住一格會轉 GCD 的技能，歪一點沒關係。</li>
        <li>打木人。第一輪 GCD 用來找圖示的位置，之後開始計算。</li>
        <li>故意慢按幾次，看「慢按」記下的次數和秒數對不對。</li>
        <li>想留紀錄時按「開始錄」，打完按「停止」。</li>
      </ol>
      <div className="buttons">
        <button onClick={() => send({ type: 'region.pick' })}>{app.region ? '重新框選' : '框選圖示'}</button>
        <button disabled={!app.region} onClick={() => send({ type: 'watch.set', value: !app.watching })}>{app.watching ? '關掉監看' : '打開監看'}</button>
        <button className={app.recording ? 'stop' : 'main'} disabled={!app.watching} onClick={() => send({ type: 'record.set', value: !app.recording })}>
          {app.recording ? `停止（${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}）` : '開始錄'}
        </button>
      </div>
      <Live app={app} counts />
      <p className="note">只會存框起來的那一格，存在你電腦的「文件／桌面小工具測試」。</p>
    </>
  );
}

const Folder = () => <button className="line" onClick={() => send({ type: 'folder.open' })}>打開結果資料夾</button>;

/** Trying out and recording what the GCD monitor sees. */
export function RecordPage({ app }: { app: AppState }) {
  return (
    <div className="tests">
      <p className="hint">GCD 監控判斷得不準時，在這裡看它看到什麼，錄下來傳給 Claude 調整。</p>
      <Check id="watch" title="看轉圈" app={app}><Watcher app={app} /></Check>
      <Folder />
    </div>
  );
}
