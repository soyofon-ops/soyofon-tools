import { getSessionMessages, listSessions } from '@anthropic-ai/claude-agent-sdk';
import { partsOf, type TalkLine, type TalkPart, type TalkView } from '../../shared/talks';
import { within } from './folder';

const MOST = 300;

/** The user's talks with Claude Code on this computer. They are only ever read. */
export class Talks {
  private known = new Map<string, TalkLine>();
  /** Talks of this program itself are held here and are left out. */
  constructor(private readonly own: string) {}

  async list(): Promise<TalkLine[]> {
    // without those that programs held, such as this one
    const all = await listSessions({ limit: MOST, includeProgrammatic: false });
    const lines = all.filter((s) => s.cwd && !s.archived && !within(this.own, s.cwd)).map((s): TalkLine => ({
      id: s.sessionId, title: (s.customTitle || s.summary || s.firstPrompt || '').replace(/\s+/g, ' ').trim().slice(0, 120) || '沒有標題', folder: s.cwd!, branch: s.gitBranch && s.gitBranch !== 'HEAD' ? s.gitBranch : null, at: s.lastModified,
    }));
    this.known = new Map(lines.map((t) => [t.id, t]));
    return lines;
  }
  /** Only a talk that was listed can be opened. */
  find(id: unknown): TalkLine | undefined { return typeof id === 'string' ? this.known.get(id) : undefined; }

  async parts(t: TalkLine): Promise<TalkPart[]> { return partsOf(await getSessionMessages(t.id)); }
  /** The last `count` parts, or null if nothing is left of it. */
  async read(id: unknown, count: unknown): Promise<TalkView | null> {
    const t = this.find(id);
    const parts = t ? await this.parts(t) : [];
    const from = Math.max(0, parts.length - (typeof count === 'number' && count > 0 ? count : 60));
    return t && parts.length ? { id: t.id, parts: parts.slice(from), before: from } : null;
  }
}
