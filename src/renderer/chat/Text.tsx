import type { ReactNode } from 'react';

/** The bits of Markdown an answer is written with. Everything becomes plain elements, never markup from the text itself. */
const PIECE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()（）「」，。、；]+[^\s<>()（）「」，。、；.,;:!?])/g;

const Link = ({ to, children }: { to: string; children: ReactNode }) => <button className="link" title={to} onClick={() => window.api.desk.do({ type: 'web', url: to })}>{children}</button>;
const short = (u: string) => { try { const x = new URL(u); const p = x.pathname === '/' ? '' : decodeURI(x.pathname); return x.hostname.replace(/^www\./, '') + (p.length > 28 ? `${p.slice(0, 27)}…` : p); } catch { return u; } };

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of s.matchAll(PIECE)) {
    if (m.index > at) out.push(s.slice(at, m.index));
    if (m[1]) out.push(<code key={m.index}>{m[1].slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={m.index}>{m[2].slice(2, -2)}</strong>);
    else if (m[3]) out.push(<Link key={m.index} to={m[4]!}>{m[3]}</Link>);
    else out.push(<Link key={m.index} to={m[5]!}>{short(m[5]!)}</Link>);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}

const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function Text({ children }: { children: string }) {
  const lines = children.split('\n');
  const out: ReactNode[] = [];
  for (let i = 0; i < lines.length;) {
    const l = lines[i]!;
    const key = i;
    if (/^\s*```/.test(l)) {
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]!); i++) code.push(lines[i]!);
      i++;
      out.push(<pre key={key}>{code.join('\n')}</pre>);
    } else if (/^\s*\|.*\|/.test(l) && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1] ?? '')) {
      const rows: string[][] = [];
      for (i += 2; i < lines.length && /\|/.test(lines[i]!); i++) rows.push(cells(lines[i]!));
      out.push(<div key={key} className="table"><table><thead><tr>{cells(l).map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead><tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>)}</tbody></table></div>);
    } else if (/^\s*([-*•]|\d+[.)、])\s+/.test(l)) {
      const numbered = /^\s*\d/.test(l);
      const items: { text: string; deep: boolean }[] = [];
      for (; i < lines.length; i++) {
        const m = /^(\s*)(?:[-*•]|\d+[.)、])\s+(.*)$/.exec(lines[i]!);
        if (m) items.push({ text: m[2]!, deep: m[1]!.length > 1 });
        else if (/^\s{2,}\S/.test(lines[i]!) && items.length) items.at(-1)!.text += ` ${lines[i]!.trim()}`;
        else break;
      }
      const List = numbered ? 'ol' : 'ul';
      const start = numbered ? parseInt(l.trim(), 10) : undefined;
      out.push(<List key={key} start={start}>{items.map((x, k) => <li key={k} className={x.deep ? 'deep' : undefined}>{inline(x.text)}</li>)}</List>);
    } else if (/^\s*#{1,6}\s/.test(l)) { out.push(<h3 key={key}>{inline(l.replace(/^\s*#+\s*/, ''))}</h3>); i++; } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { out.push(<hr key={key} />); i++; } else if (/^\s*>/.test(l)) {
      const q: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]!); i++) q.push(lines[i]!.replace(/^\s*>\s?/, ''));
      out.push(<blockquote key={key}>{inline(q.join('\n'))}</blockquote>);
    } else if (!l.trim()) i++;
    else {
      const p: string[] = [];
      for (; i < lines.length && lines[i]!.trim() && !/^\s*(```|#{1,6}\s|>|[-*•]\s|\d+[.)、]\s|\|.*\|)/.test(lines[i]!); i++) p.push(lines[i]!);
      if (!p.length) p.push(lines[i++]!);
      out.push(<p key={key}>{inline(p.join('\n'))}</p>);
    }
  }
  return <div className="md">{out}</div>;
}
