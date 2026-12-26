import { useEffect, useState } from 'react';
import { keyName, shortcutOf } from '../../shared/keys';
import type { AppState, TrackKey } from '../../shared/types';

export const TRACK_KEYS: { id: TrackKey; name: string; note: string }[] = [
  { id: 'toggle', name: '開始或暫停', note: '從倒數開始，再按一次就停住' },
  { id: 'align', name: '對齊', note: '慢了的時候，在按下 GCD 的同時按，軸會接到那一個 GCD' },
  { id: 'back', name: '退一個 GCD', note: '漏打一個 GCD 時用' },
  { id: 'restart', name: '從頭開始', note: '回到倒數並馬上開始' },
];

/** What every combination is used for in this program. */
const usedFor = (app: AppState): [string, string][] => [
  ['Control+Alt+L', '鎖定'], ['Control+Alt+R', '錄製'], [app.secretary.key, `和${app.helper.name}說話`], ...TRACK_KEYS.map((k): [string, string] => [app.track.keys[k.id], k.name]),
];

/** A row with one shortcut, which is changed by pressing the new one. */
export function Shortcut({ name, note, keys, app, onChange }: { name: string; note: string; keys: string; app: AppState; onChange: (keys: string) => void }) {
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
      const other = s.keys !== keys && usedFor(app).find(([k]) => k === s.keys);
      if (other) { setProblem(`${keyName(s.keys)} 已經用在「${other[1]}」`); return; }
      setProblem('');
      if (s.keys !== keys) onChange(s.keys);
      setTyping(false);
    };
    const stop = () => setTyping(false);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', stop);
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('blur', stop); window.api.send({ type: 'keys.pause', value: false }); };
  }, [typing, keys, app.track.keys, app.secretary.key]);
  const used = app.shortcutsTaken.includes(keyName(keys));
  return (
    <div className="row">
      <div className="grow">{name}<small className={problem || used ? 'bad' : ''}>{problem || (used ? '這組鍵被別的程式用掉了，請換一組' : note)}</small></div>
      <button className="line key" aria-label={`${name}的快捷鍵，現在是 ${keyName(keys)}`} onClick={() => { setProblem(''); setTyping(!typing); }}>{typing ? '按下新的鍵…' : keyName(keys)}</button>
    </div>
  );
}
