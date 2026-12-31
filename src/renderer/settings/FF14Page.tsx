import { useState } from 'react';
import type { AppState } from '../../shared/types';
import { Icon } from '../ui/Icon';

const { send } = window.api;

/** Where the planner and the mitigation timeline are opened, and the key for FFLogs. */
export function FF14Page({ app }: { app: AppState }) {
  const [sure, setSure] = useState(false);
  return (
    <>
      <section className="doors">
        <div className="door">
          <span className="badge"><Icon name="plan" size={24} /></span>
          <div className="grow"><b>排軸器</b><small>{app.plan.job}，{app.plan.name}</small></div>
          <button className="line soft" onClick={() => send({ type: 'rotation.open', page: 'skills' })}>職業與技能</button>
          <button className="line" onClick={() => send({ type: 'rotation.open' })}>打開排軸器</button>
        </div>
        <div className="door">
          <span className="badge"><Icon name="shield" size={24} /></span>
          <div className="grow"><b>減傷軸</b><small>{app.mitigation ? `上次看 ${app.mitigation}` : '排每一招要用的減傷，可以從 FFLogs 匯入'}</small></div>
          <button className="line" onClick={() => send({ type: 'mitigation.open' })}>打開減傷軸</button>
        </div>
      </section>
      <section>
        <h2>FFLogs</h2>
        <div className="row">
          <div className="grow">{app.fflogs ? '已連接' : '未連接'}<small>{app.fflogs ? '減傷軸匯入紀錄時使用，金鑰加密存在這台電腦' : '減傷軸要匯入紀錄時才需要'}</small></div>
          {app.fflogs && (sure
            ? <><button className="line soft" onClick={() => setSure(false)}>不清除</button><button className="line danger" onClick={() => { setSure(false); send({ type: 'fflogs.forget' }); }}>確定清除</button></>
            : <button className="line soft" onClick={() => setSure(true)}>清除金鑰</button>)}
          <button className="line" onClick={() => send({ type: 'mitigation.open', page: 'connect' })}>{app.fflogs ? '換一組' : '連接'}</button>
        </div>
      </section>
      {!app.trackOffered && <p className="hint">浮動軸和 GCD 監控目前只有 Windows 版。</p>}
    </>
  );
}
