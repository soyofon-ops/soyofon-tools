import { useState } from 'react';
import { Sheet } from './parts';

/** The first time: a key of one's own, because FFLogs only answers with one. */
export function Connect({ change, done, leave }: { /** There is one already. */ change: boolean; done: () => void; leave: () => void }) {
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [state, setState] = useState<{ busy: boolean; say: string; kept: boolean }>({ busy: false, say: '', kept: true });
  const go = async () => {
    setState({ busy: true, say: '', kept: true });
    const r = await window.api.logs.connect(id, secret);
    if (!r.ok) setState({ busy: false, say: r.error, kept: true });
    else if (r.value.kept) done();
    else setState({ busy: false, say: '', kept: false });
  };
  if (!state.kept) return <Sheet title="已經連接 FFLogs"><p>這台電腦沒辦法加密保存金鑰，所以沒有存下來。關掉程式後要再貼一次。</p><div className="ends"><button className="primary" onClick={done}>繼續</button></div></Sheet>;
  return (
    <Sheet title={change ? '換一組 FFLogs 金鑰' : '第一次匯入前，先連接 FFLogs'} note="FFLogs 要用你自己的帳號申請一組金鑰，程式才能讀公開的紀錄。只要做一次。">
      <ol className="steps">
        <li><b className="num">1</b><div><b>打開 FFLogs 的金鑰頁面，登入</b><span>按下面的按鈕，會用瀏覽器打開。</span></div></li>
        <li><b className="num">2</b><div><b>建立一組新的 Client</b><span>名稱隨意填。如果一定要填網址，填 http://localhost 就好。不要勾 Public Client，勾了就沒有 Client Secret。</span></div></li>
        <li><b className="num">3</b><div><b>把兩段代碼貼回來</b><span>頁面上的 Client ID 和 Client Secret。</span></div></li>
      </ol>
      <form onSubmit={(e) => { e.preventDefault(); if (id.trim() && secret.trim() && !state.busy) void go(); }}>
        <div className="two">
          <label className="field">Client ID<input value={id} autoComplete="off" spellCheck={false} onChange={(e) => setId(e.target.value)} /></label>
          <label className="field">Client Secret<input type="password" value={secret} autoComplete="off" onChange={(e) => setSecret(e.target.value)} /></label>
        </div>
        <p>金鑰加密存在這台電腦，只會送給 FFLogs。隨時可以在設定裡清掉。</p>
        {state.say && <p className="bad" role="alert">{state.say}</p>}
        <div className="ends"><button type="button" className="line" onClick={() => window.api.send({ type: 'fflogs.page' })}>打開 FFLogs 金鑰頁面</button><span className="grow" /><button type="button" className="line" onClick={leave}>{change ? '取消' : '先手動排'}</button><button className="primary" disabled={!id.trim() || !secret.trim() || state.busy}>{state.busy ? '正在連接…' : '連接'}</button></div>
      </form>
    </Sheet>
  );
}
