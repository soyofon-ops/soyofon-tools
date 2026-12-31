import { useEffect, useState } from 'react';
import type { Desk } from '../../shared/secretary';
import { levelOf, sayAge, sayReset } from '../../shared/usage';
import { Icon } from '../ui/Icon';

const EVERY = 5 * 60_000;
const refresh = () => window.api.desk.do({ type: 'usage.check' });

/** How much of the Claude plan is used. Kept fresh only while this page is looked at. */
export function UsageSection({ desk }: { desk: Desk }) {
  const { usage: u, link } = desk;
  const ready = link.state === 'ready';
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  useEffect(() => { setNow(Date.now()); }, [u.at]);
  useEffect(() => {
    if (!ready) return;
    refresh();
    const t = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, EVERY);
    return () => clearInterval(t);
  }, [ready]);
  // while the connection is looked at again, what was here stays
  if (!ready && !(link.state === 'checking' && u.at !== null)) return null;
  const age = u.at !== null && u.meters.length ? sayAge(u.at, now) : '';
  return (
    <section>
      <div className="usagehead">
        <h2>Claude 用量</h2>
        {u.plan && <span className="plantag">{u.plan} 方案</span>}
        <span className="when" role="status">{u.busy ? '正在更新' : u.failed && age ? `這次沒更新到，這是 ${age.replace('更新', '的數字')}` : age}</span>
        <button className="line soft" disabled={u.busy || !ready} onClick={refresh}>重新整理</button>
      </div>
      {u.meters.map((m) => {
        const level = levelOf(m.used);
        return (
          <div className="meter" key={m.id} data-level={level}>
            <div><b>{m.name}</b><small>{sayReset(m.resets, now) || (m.free ? 'Ultra 方案沒有 5 小時限制，只看每週用量' : m.used === null ? 'Claude 這次沒有回報' : '')}</small>{level !== 'fine' && <em><Icon name="warn" size={15} />{level === 'full' ? '用完了' : '快用完了'}</em>}<span>{m.free ? '沒有限制' : m.used === null ? '沒有數字' : `已用 ${m.used}%`}</span></div>
            {m.used !== null && <span className="track" role="meter" aria-label={`${m.name}已用`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={m.used}><i style={{ width: `${m.used}%` }} /></span>}
          </div>
        );
      })}
      <p className="hint after">
        {u.meters.length ? '整個 Claude 帳號的用量，在網頁、手機或 Claude Code 用掉的也算在內。'
          : u.none ? (link.state === 'ready' && link.account.includes('API') ? '你用的是 API 金鑰，按量計費，沒有方案額度可以顯示。' : '你現在的登入方式沒有提供方案額度。')
            : u.failed ? '現在拿不到用量，不影響和秘書說話。過一會兒再按「重新整理」，或把 Claude Code 更新到最新版。'
              : '正在向 Claude Code 查用量。'}
      </p>
    </section>
  );
}
