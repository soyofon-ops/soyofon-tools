import { useState } from 'react';
import { sourceName, type Extras, type Mcp } from '../../shared/extras';
import { sayAge } from '../../shared/usage';
import { Icon } from '../ui/Icon';
import { Segments } from '../ui/controls';
import { useDesk } from './useDesk';

type Kind = 'mcps' | 'skills' | 'plugins';
const ABOUT: Record<Kind, string> = {
  mcps: 'MCP 讓 Claude Code 連到別的服務或程式。',
  skills: 'Skill 是寫好的做事方法，Claude Code 需要時會自己拿來用。',
  plugins: 'Plugin 是打包好的一組功能，裡面可以有 Skill 和 MCP。',
};
const NONE: Record<Kind, string> = { mcps: '還沒有設定 MCP。', skills: '還沒有加 Skill。', plugins: '還沒有裝 Plugin。' };
const STATE: Record<Mcp['state'], string> = { on: '已連上', login: '要登入', failed: '連不上', waiting: '還在連', off: '已關閉' };

function List({ kind, extras: x }: { kind: Kind; extras: Extras }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = kind === 'mcps'
    ? x.mcps.map((m) => ({ name: m.name, note: `${sourceName(m.source)}・${m.at}`, state: m.state as string, word: STATE[m.state], more: m.state === 'on' ? (m.tools.length ? <><p>{m.tools.length} 個工具</p><ul className="tooltags">{m.tools.map((t) => <li key={t}>{t}</li>)}</ul></> : <p>沒有提供工具。</p>) : <p>{m.state === 'login' ? '在終端機打開 Claude Code，輸入 /mcp 就能登入。' : m.state === 'failed' ? '服務沒開、網址不對，或少裝了程式。在 Claude Code 輸入 /mcp 可以看原因。' : m.state === 'off' ? '在 Claude Code 裡關掉了。' : '過一會兒再按「重新整理」。'}</p> }))
    : kind === 'skills'
      ? x.skills.map((s) => ({ name: s.name, note: s.about, state: '', word: sourceName(s.source), more: <p>{s.about}</p> }))
      : x.plugins.map((p) => ({ name: p.name, note: p.about, state: p.on ? 'on' : 'off', word: p.on ? '使用中' : '已關閉', more: <><p>{p.about}</p><p>{[p.version && `版本 ${p.version}`, `來自 ${p.market}`, `${p.skills} 個 Skill`, `${p.mcps} 個 MCP`].filter(Boolean).join('・')}</p></> }));
  if (!rows.length) return <p className="hint after">{NONE[kind]}</p>;
  return (
    <ul className="cards extras">
      {rows.map((r) => (
        <li className="card" key={r.name}>
          <button className="extra" aria-expanded={open === r.name} onClick={() => setOpen(open === r.name ? null : r.name)}>
            <span className="open"><b>{r.name}</b>{open !== r.name || kind === 'mcps' ? <small>{r.note}</small> : null}</span>
            <span className="word" data-state={r.state || undefined}>{r.word}</span>
            <span className="turn" data-open={open === r.name || undefined}><Icon name="down" size={18} /></span>
          </button>
          {open === r.name && <div className="extrabody">{r.more}</div>}
        </li>
      ))}
    </ul>
  );
}

/** What is set up in the user's own Claude Code. Nothing can be changed here. */
export function ExtrasPage() {
  const desk = useDesk();
  const [kind, setKind] = useState<Kind>('mcps');
  if (!desk) return null;
  const x = desk.extras;
  return (
    <section>
      <div className="usagehead">
        <h2>這台電腦的 Claude Code</h2>
        <span className="when" role="status">{x.busy ? '正在讀取' : x.at !== null ? sayAge(x.at, Date.now()) : ''}</span>
        <button className="line soft" disabled={x.busy}>重新整理</button>
      </div>
      <p className="hint">這裡只能看，要新增或修改請到 Claude Code。秘書和子機器人不會用到這些。</p>
      <Segments label="種類" value={kind} options={[{ id: 'mcps', name: `MCP ${x.mcps.length}` }, { id: 'skills', name: `Skill ${x.skills.length}` }, { id: 'plugins', name: `Plugin ${x.plugins.length}` }]} onChange={setKind} />
      <p className="hint extrahint">{ABOUT[kind]}</p>
      <List key={kind} kind={kind} extras={x} />
    </section>
  );
}
