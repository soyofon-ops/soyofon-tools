import { createSdkMcpServer, deleteSession, query, tool, type McpServerConfig, type Options, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join as joinPath, relative, resolve } from 'node:path';
import { z } from 'zod';
import { MAX_BOTS, type Ability, type Model } from '../../shared/secretary';

export interface Seen { type: 'image/png' | 'image/jpeg'; data: string }
export interface Job {
  claude: string;
  prompt: string;
  /** Looked at together with the prompt. */
  pictures?: Seen[];
  system: string;
  model: Model;
  ability: Ability;
  /** Where it runs. */
  cwd: string;
  /** `cwd` is its working folder: it reads there, and changes files if it may, and touches nothing else. */
  folder?: { write: boolean };
  /** A file in its folder was changed, told from there. */
  onChanged?: (file: string) => void;
  signal: AbortSignal;
  servers?: Record<string, McpServerConfig>;
  resume?: string | null;
  /** Keep the talk, so that it can go on later. */
  keep?: boolean;
  onText?: (all: string) => void;
  onTool?: (name: string, input: unknown) => void;
  /** She needs a decision. Null: nobody answered. */
  onAsk?: (questions: unknown, signal: AbortSignal) => Promise<Record<string, string> | null>;
}
export interface Outcome { text: string; session: string | null; problem: { code: string; detail: string } | null }

type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: unknown } | { type: 'thinking' };
const TOOLS: Record<Ability, string[]> = { think: [], web: ['WebSearch', 'WebFetch'] };
const READING = ['Read', 'Glob', 'Grep'];
const WRITING = ['Edit', 'Write'];
/** Handing work out takes as long as the work does. */
const PATIENCE = String(60 * 60 * 1000);
process.env['CLAUDE_CODE_STREAM_CLOSE_TIMEOUT'] ??= PATIENCE;

/** Where a path really leads, also for a file that is not there yet. Null for a link that leads nowhere. */
function real(p: string): string | null {
  try { return realpathSync.native(p); } catch { /* not there */ }
  try { lstatSync(p); return null; } catch { /* no dead link either */ }
  const up = dirname(p);
  if (up === p) return p;
  const above = real(up);
  return above && joinPath(above, basename(p));
}
/** The way from the folder to the path, or null if that is outside. */
function inside(folder: string, path: string): string | null {
  const home = real(folder);
  const there = real(resolve(folder, path));
  if (!home || !there) return null;
  const r = relative(home, there);
  return r === '' || (r !== '..' && !/^\.\.[\\/]/.test(r) && !isAbsolute(r)) ? r : null;
}
export const within = (folder: string, path: string): boolean => inside(folder, path) !== null;

/** Files in these decide what other programs run, so a helper leaves them alone. */
const KEPT = ['.git', '.claude', '.vscode', '.idea', '.husky', '.mcp.json'];

/** Why a tool may not be used like this in a working folder, or null if it may. */
export function fence(folder: string, write: boolean, name: string, input: Record<string, unknown>): string | null {
  const changes = WRITING.includes(name);
  if (!READING.includes(name) && !(changes && write)) return changes ? '這個工作目錄只能讀，不能修改。' : '這個動作沒有開放。';
  const outside = '這在工作目錄外面，不能碰。';
  const at = name === 'Glob' || name === 'Grep' ? input['path'] ?? '.' : input['file_path'];
  if (typeof at !== 'string' || at.startsWith('~')) return outside;
  const way = inside(folder, at);
  if (way === null) return outside;
  const pattern = name === 'Glob' ? input['pattern'] : undefined;
  if (typeof pattern === 'string' && (isAbsolute(pattern) || pattern.startsWith('~') || pattern.split(/[\\/]/).includes('..'))) return outside;
  // Windows takes a name with dots or blanks after it for the same name
  if (changes && way.split(/[\\/]/).some((x) => KEPT.includes(x.toLowerCase().replace(/[. ]+$/, '')))) return '這是別的程式的設定，不能修改。';
  return null;
}

/** The pictures first, each with its number, and then the words about them. */
export function contentOf(prompt: string, pictures: Seen[] = []): SDKUserMessage['message']['content'] {
  if (!pictures.length) return prompt;
  return [
    ...pictures.flatMap((p, i) => [
      ...(pictures.length > 1 ? [{ type: 'text' as const, text: `圖 ${i + 1}：` }] : []),
      { type: 'image' as const, source: { type: 'base64' as const, media_type: p.type, data: p.data } },
    ]),
    { type: 'text' as const, text: prompt },
  ];
}

/** One question to Claude Code on this computer, from start to finish. */
export async function run(job: Job): Promise<Outcome> {
  let finish!: () => void;
  const finished = new Promise<void>((r) => { finish = r; });
  // kept open until the answer is there: closing it earlier would cut off the tools that run in this program
  async function* say(): AsyncGenerator<SDKUserMessage> {
    yield { type: 'user', message: { role: 'user', content: contentOf(job.prompt, job.pictures) }, parent_tool_use_id: null };
    await finished;
  }
  const abortController = new AbortController();
  const stop = () => abortController.abort();
  if (job.signal.aborted) return { text: '', session: null, problem: null };
  job.signal.addEventListener('abort', stop, { once: true });
  let stderr = '';
  const { folder } = job;
  const tools = folder ? [...READING, ...(folder.write ? WRITING : [])] : TOOLS[job.ability];
  const own = Object.keys(job.servers ?? {}).map((n) => `mcp__${n}__*`);
  const options: Options = {
    pathToClaudeCodeExecutable: job.claude,
    systemPrompt: job.system,
    cwd: job.cwd,
    abortController,
    // nothing from the user's own Claude Code setup comes along: no hooks, no connectors, no CLAUDE.md
    settingSources: [],
    strictMcpConfig: true,
    mcpServers: job.servers ?? {},
    tools: [...tools, ...(job.onAsk ? ['AskUserQuestion'] : [])],
    allowedTools: [...(folder ? [] : TOOLS[job.ability]), ...own],
    permissionMode: 'default',
    // Claude Code lets some reading through without asking, so the fence stands before every single use
    ...(folder ? { hooks: {
      PreToolUse: [{ hooks: [async (e) => {
        // a failure here would count as leave, so it is made a refusal
        let why: string | null = '檢查不了這個動作，所以沒有做。';
        try { why = e.hook_event_name === 'PreToolUse' ? fence(job.cwd, folder.write, e.tool_name, (e.tool_input ?? {}) as Record<string, unknown>) : null; } catch (x) { console.error(x); }
        return why ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } } : {};
      }] }],
      PostToolUse: [{ hooks: [async (e) => {
        const at = e.hook_event_name === 'PostToolUse' && WRITING.includes(e.tool_name) ? (e.tool_input as Record<string, unknown> | null)?.['file_path'] : null;
        const way = typeof at === 'string' ? inside(job.cwd, at) : null;
        if (way) job.onChanged?.(way);
        return {};
      }] }],
    } satisfies Options['hooks'] } : {}),
    // and nothing is let through that was not meant to be
    canUseTool: async (name, input, { signal }) => {
      if (name === 'AskUserQuestion' && job.onAsk) {
        const answers = await job.onAsk(input['questions'], signal);
        return answers ? { behavior: 'allow', updatedInput: { questions: input['questions'], answers } } : { behavior: 'deny', message: '使用者沒有回答。' };
      }
      const why = folder ? fence(job.cwd, folder.write, name, input) : '這個動作沒有開放。';
      return why ? { behavior: 'deny', message: why } : { behavior: 'allow', updatedInput: input };
    },
    includePartialMessages: !!job.onText,
    persistSession: !!job.keep,
    maxTurns: folder ? 120 : 40,
    env: { ...process.env, MCP_TOOL_TIMEOUT: PATIENCE, CLAUDE_CODE_STREAM_CLOSE_TIMEOUT: PATIENCE, CLAUDE_AGENT_SDK_CLIENT_APP: 'desktop-tools' },
    stderr: (s) => { stderr = (stderr + s).slice(-2000); },
    ...(job.model === 'auto' ? {} : { model: job.model }),
    ...(job.resume ? { resume: job.resume } : {}),
  };

  let settled = '';
  let live = '';
  let session: string | null = null;
  let problem: Outcome['problem'] = null;
  const join = (a: string, b: string) => (a && b ? `${a.trimEnd()}\n\n${b}` : a + b);
  const tell = () => job.onText?.(join(settled, live));
  try {
    const q = query({ prompt: say(), options });
    for await (const m of q) {
      if ('session_id' in m && typeof m.session_id === 'string') session = m.session_id;
      if (m.type === 'stream_event' && !m.parent_tool_use_id) {
        const e = m.event;
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { live += e.delta.text; tell(); }
      } else if (m.type === 'assistant' && !m.parent_tool_use_id) {
        const blocks = m.message.content as Block[];
        const said = blocks.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
        if (m.error) { problem = { code: m.error, detail: said }; live = ''; continue; }
        if (said) { settled = join(settled, said); live = ''; tell(); }
        for (const b of blocks) if (b.type === 'tool_use') job.onTool?.(b.name, b.input);
      } else if (m.type === 'result') {
        if (m.subtype !== 'success') problem ??= { code: m.subtype, detail: m.errors.join('\n') };
        else if (m.is_error) problem ??= { code: 'error', detail: m.result };
        else { problem = null; if (!settled) settled = m.result; }
        finish();
        break;
      }
    }
    q.close();
  } catch (e) {
    if (!job.signal.aborted) problem ??= { code: 'exit', detail: [e instanceof Error ? e.message : String(e), stderr].filter(Boolean).join('\n') };
  } finally {
    finish();
    job.signal.removeEventListener('abort', stop);
  }
  return { text: join(settled, live).trim(), session, problem: job.signal.aborted ? null : problem };
}

/** Takes away what Claude Code kept of one talk. */
export async function forget(session: string, cwd: string): Promise<void> {
  try { await deleteSession(session, { dir: cwd }); } catch (e) { console.error(e); }
}

export interface Handed { bot: string; task: string }

/** The tool the secretary hands work out with. It answers when every helper is done. */
/** A plan as she writes it down. */
const WISH = {
  id: z.string().optional().describe('要改現有的排程時，它的 id'),
  bot: z.string(),
  task: z.string().min(1).describe('完整的工作內容，要能單獨看懂；做的時候沒有人能回答問題'),
  repeat: z.enum(['once', 'daily', 'weekly', 'hours']).describe('只做一次、每天、每週某幾天、每隔幾小時'),
  time: z.string().optional().describe('幾點做，HH:MM，24 小時制。once、daily、weekly 用'),
  date: z.string().optional().describe('哪一天，YYYY-MM-DD。once 用'),
  days: z.array(z.number().int().min(0).max(6)).optional().describe('星期幾，0 是週日。weekly 用'),
  every: z.number().int().min(1).max(12).optional().describe('隔幾小時。hours 用'),
  from: z.string().optional().describe('從幾點開始，HH:MM。hours 用'),
  to: z.string().optional().describe('到幾點為止，HH:MM。hours 用'),
  catch_up: z.boolean().optional().describe('那時電腦關著的話，開機後要不要補做一次。預設要；過了時間就沒意義的（例如提醒）填 false'),
  tell: z.boolean().optional().describe('做完要不要用氣泡告訴使用者。預設要'),
};
export type Wish = z.infer<z.ZodObject<typeof WISH>>;

/** What she can do in this program. */
export const deskServer = (names: string[], does: { assign: (jobs: Handed[]) => Promise<string>; schedule: (w: Wish) => Promise<string>; pause: (id: string) => string }): McpServerConfig => {
  const said = (text: string) => ({ content: [{ type: 'text' as const, text }] });
  const who = `子機器人的名字：${names.join('、')}`;
  return createSdkMcpServer({
    name: 'desk', version: '1.0.0', alwaysLoad: true,
    tools: [
      tool('assign', '把工作交給子機器人。可以一次交給好幾個，它們同時進行，全部做完才會回報告。',
        { jobs: z.array(z.object({ bot: z.string().describe(who), task: z.string().describe('完整的工作內容，要能單獨看懂') })).min(1).max(MAX_BOTS) },
        async (a) => said(await does.assign(a.jobs))),
      tool('schedule', '新增排程，或改現有的排程：到時間由子機器人自動做。會先拿給使用者看，他同意才算數。一次一個。', { ...WISH, bot: z.string().describe(who) }, async (a) => said(await does.schedule(a))),
      tool('pause_schedule', '停掉一個現有的排程。', { id: z.string() }, async (a) => said(does.pause(a.id))),
    ],
  });
};
