import { MAC } from '../../shared/keys';
import { NOTES } from '../../shared/notes';
import type { AppState, Command } from '../../shared/types';
import type { Online } from '../../shared/update';

const send = (c: Command) => window.api.send(c);
const List = ({ of }: { of: string[] }) => <ul className="notes">{of.map((x) => <li key={x}>{x}</li>)}</ul>;

const SAYS: Record<Online['state'], string> = {
  unknown: '還沒問過 GitHub。',
  ok: '已經是最新的。',
  signin: MAC ? 'GitHub 還沒登入，或登入的帳號看不到這個專案。先裝好 Git Credential Manager，再按「檢查更新」就會跳出登入視窗。' : 'GitHub 還沒登入，或登入的帳號看不到這個專案。按「檢查更新」會跳出登入視窗。',
  offline: '連不上 GitHub，連上網路後會再試。',
  nogit: `這台電腦找不到 Git，所以沒辦法從 GitHub 拿更新。${MAC ? '在終端機執行 xcode-select --install 裝好' : '裝好 Git '}再試，或自己選檔案。`,
  disk: '更新檔寫不進這台電腦，可能暫時被別的程式占住。再按一次「檢查更新」。',
  failed: 'GitHub 沒有正常回應，晚點再試。',
};

export function UpdatePage({ app }: { app: AppState }) {
  const { found, busy, problem, fresh, online } = app.update;
  const at = online.at && new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(online.at);
  const trouble = !!problem || !['ok', 'unknown'].includes(online.state);
  const wait = app.helper.busy ? `${app.helper.name}正在做事，做完再更新` : app.recording ? '正在錄圖示，錄完再更新' : '';
  return (
    <>
      {found && (
        <section className="new">
          <h2>有新版 {found.version}</h2>
          <List of={found.notes} />
          {found.whole ? <p className="hint">這版改到了程式的底層，要下載整個程式（{MAC ? 'Mac 版 .dmg' : 'DesktopTools-windows.zip'}）換掉。</p> : <>
            <button className="line full" disabled={!!busy || !!wait} onClick={() => send({ type: 'update.install' })}>{busy === 'installing' ? '正在更新' : '更新並重新開啟'}</button>
            <p className="hint">{wait || '只要幾秒。設定、軸和對話都會留著。'}</p>
          </>}
        </section>
      )}
      <section>
        <h2>{fresh ? `已經更新到 ${app.version}` : `現在是 ${app.version}`}</h2>
        <List of={NOTES} />
      </section>
      <section>
        <h2>檢查更新</h2>
        <p className="hint">開著的時候每小時會自己問一次 GitHub。有新版就先下載好，等你按更新。</p>
        <div className="buttons"><button className="line" disabled={!!busy} onClick={() => send({ type: 'update.look' })}>{busy === 'looking' ? '正在檢查' : '檢查更新'}</button><button className="line soft" disabled={!!busy || !!wait} onClick={() => send({ type: 'update.pick' })}>自己選檔案</button></div>
        <p className={trouble ? 'hint after bad' : 'hint after'} role="status">{problem ?? (busy ? '' : `${online.state === 'ok' && found ? '新版已經下載好了。' : SAYS[online.state]}${at ? `（${at} 檢查）` : ''}`)}</p>
      </section>
    </>
  );
}
