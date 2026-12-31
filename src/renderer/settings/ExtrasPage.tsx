import { useEffect, useState } from 'react';
import { sourceName, type Extras, type Mcp, type Source } from '../../shared/extras';
import { sayAge } from '../../shared/usage';
import { Icon } from '../ui/Icon';
import { Segments } from '../ui/controls';
import { useDesk } from './useDesk';

type Kind = 'mcps' | 'skills' | 'plugins';
const ABOUT: Record<Kind, string> = {
  mcps: 'MCP 讓 Claude Code 連到別的服務或程式。',
  skills: 'Skill 是寫好的做事方法，Claude Code 需要時會拿來用，你也可以輸入「/名稱」來用。',
  plugins: 'Plugin 是打包好的一組功能，裡面可以有 Skill 和 MCP。',
};
const NONE: Record<Kind, string> = { mcps: '還沒有設定 MCP。', skills: '還沒有加 Skill。', plugins: '還沒有裝 Plugin。' };
const STATE: Record<Mcp['state'], string> = { on: '已連上', login: '要登入', failed: '連不上', waiting: '還在連', off: '已關閉', unsure: '還沒同意' };
const HELP: Record<Exclude<Mcp['state'], 'on'>, string> = {
  login: '在終端機打開 Claude Code，輸入 /mcp 就能登入。', failed: '服務沒開、網址不對，或少裝了程式。在 Claude Code 輸入 /mcp 可以看原因。', off: '在 Claude Code 裡關掉了。',
  waiting: '過一會兒再按「重新整理」。', unsure: '這個專案附帶的 MCP，要在那個目錄打開 Claude Code，同意後才會用。',
};
const FRESH = 5 * 60_000;
const refresh = () => window.api.desk.do({ type: 'extras.check' });
const keyOf = (name: string, s: Source) => `${name}|${sourceName(s)}`;

function List({ kind, extras: x }: { kind: Kind; extras: Extras }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = kind === 'mcps'
    ? x.mcps.map((m) => ({ key: keyOf(m.name, m.source), name: m.name, note: [sourceName(m.source), m.at].filter(Boolean).join('・'), state: m.state as string, word: STATE[m.state], more: m.state === 'on' ? (m.tools.length ? <><p>{m.tools.length} 個工具</p><ul className="tooltags">{m.tools.map((t) => <li key={t}>{t}</li>)}</ul></> : <p>沒有提供工具。</p>) : <p>{HELP[m.state]}</p> }))
    : kind === 'skills'
      ? x.skills.map((s) => ({ key: keyOf(s.name, s.source), name: s.name, note: s.about, state: '', word: sourceName(s.source), more: <p>{s.about || '沒有寫說明。'}</p> }))
      : x.plugins.map((p) => ({ key: `${p.name}@${p.market}`, name: p.name, note: p.about, state: p.on ? 'on' : 'off', word: p.on ? '使用中' : '已關閉', more: <>{p.about && <p>{p.about}</p>}<p>{[p.version && `版本 ${p.version}`, p.market && `來自 ${p.market}`, p.skills !== null && `${p.skills} 個 Skill`, p.mcps !== null && `${p.mcps} 個 MCP`].filter(Boolean).join('・')}</p></> }));
  if (!rows.length) return <p className="hint after">{NONE[kind]}</p>;
  return (
    <ul className="cards extras">
      {rows.map((r) => (
        <li className="card" key={r.key}>
          <button className="extra" aria-expanded={open === r.key} onClick={() => setOpen(open === r.key ? null : r.key)}>
            <span className="open"><b>{r.name}</b>{open !== r.key || kind === 'mcps' ? <small>{r.note}</small> : null}</span>
            <span className="word" data-state={r.state || undefined}>{r.word}</span>
            <span className="turn" data-open={open === r.key || undefined}><Icon name="down" size={18} /></span>
          </button>
          {open === r.key && <div className="extrabody">{r.more}</div>}
        </li>
      ))}
    </ul>
  );
}

/** What is set up in the user's own Claude Code. Nothing can be changed here. */
export function ExtrasPage() {
  const desk = useDesk();
  const [kind, setKind] = useState<Kind>('mcps');
  const [now, setNow] = useState(Date.now);
  const at = desk?.extras.at ?? null;
  const loaded = !!desk;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 15_000); return () => clearInterval(t); }, []);
  useEffect(() => { setNow(Date.now()); }, [at]);
  // reading starts the user's MCP servers for a moment, so it is not done again and again
  useEffect(() => { if (loaded && (at === null || Date.now() - at > FRESH)) refresh(); }, [loaded]);
  if (!desk) return null;
  const x = desk.extras;
  const missing = desk.link.state === 'missing';
  const some = x.at !== null;
  return (
    <section>
      <div className="usagehead">
        <h2>這台電腦的 Claude Code</h2>
        <span className="when" role="status">{x.busy ? '正在讀取' : x.at !== null ? (x.failed ? `這次沒讀到，這是${sayAge(x.at, now).replace('更新', '的清單')}` : sayAge(x.at, now)) : ''}</span>
        <button className="line soft" disabled={x.busy || missing} onClick={refresh}>重新整理</button>
      </div>
      <p className="hint">這裡只能看，要新增或修改請到 Claude Code。秘書和子機器人不會用到這些。</p>
      <Segments label="種類" value={kind} options={[{ id: 'mcps', name: 'MCP', count: some ? x.mcps.length : null }, { id: 'skills', name: 'Skill', count: some ? x.skills.length : null }, { id: 'plugins', name: 'Plugin', count: some ? x.plugins.length : null }]} onChange={setKind} />
      <p className="hint extrahint">{ABOUT[kind]}</p>
      {x.missed.length > 0 && <p className="hint bad">這次沒讀到：{x.missed.join('、')}。</p>}
      {some ? <List key={kind} kind={kind} extras={x} />
        : <p className={`hint after${missing || x.failed ? ' bad' : ''}`}>{missing ? '找不到 Claude Code，請先到「連線」安裝或選執行檔。' : x.failed && !x.busy ? '讀不到清單。過一會兒再按「重新整理」，或把 Claude Code 更新到最新版。' : '正在向 Claude Code 讀清單，第一次可能要十幾秒。'}</p>}
    </section>
  );
}
