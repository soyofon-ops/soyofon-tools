import type { RemindWish } from '../../shared/remind';
import { createSdkMcpServer, deleteSession, query, tool, type McpServerConfig, type Options, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { isAbsolute } from 'node:path';
import { z } from 'zod';
import { MAX_BOTS, namesOf, type Ability, type Effort, type Mode, type Model } from '../../shared/secretary';
import { among } from './folder';
import { gitServer } from './git';
import { showTool, type ShowWish } from './show';

export interface Seen { type: 'image/png' | 'image/jpeg'; data: string }
export interface Job {
  claude: string;
  prompt: string;
  /** Looked at together with the prompt. */
  pictures?: Seen[];
  system: string;
  model: Model;
  effort: Effort;
  ability: Ability;
  /** Where it runs. */
  cwd: string;
  /** `cwd` is its working folder: its file tools reach nothing else. What it may do there without asking is up to the mode. */
  folder?: { mode: Mode; /** The ones besides `cwd`. */ more: string[] };
  /** Asks the user about one step. True is a yes, words are why not. Without it nobody is there to ask. */
  onAllow?: (step: Step, signal: AbortSignal) => Promise<true | string>;
  /** A file in its folder was changed, told from there, with the folder in front when there are several. */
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
/** Something a helper wants to do that needs a yes. */
export interface Step { kind: 'run' | 'edit'; tool: string; input: Record<string, unknown> }
export interface Outcome { text: string; session: string | null; problem: { code: string; detail: string } | null }

type Block = { type: 'text'; text: string } | { type: 'tool_use'; name: string; input: unknown } | { type: 'thinking' };
const TOOLS: Record<Ability, string[]> = { think: [], web: ['WebSearch', 'WebFetch'] };
const READING = ['Read', 'Glob', 'Grep'];
const WRITING = ['Edit', 'Write'];
/** Which of them there is depends on the computer. */
const RUNNING = ['Bash', 'PowerShell'];
/** Handing work out takes as long as the work does. */
const PATIENCE = String(60 * 60 * 1000);
process.env['CLAUDE_CODE_STREAM_CLOSE_TIMEOUT'] ??= PATIENCE;

/** Files in these decide what other programs run, so a helper leaves them alone. */
const KEPT = ['.git', '.claude', '.vscode', '.idea', '.husky', '.mcp.json'];

/** Why a tool may not be used like this in a working folder, or null if it may. */
export function fence(folders: string[], write: boolean, name: string, input: Record<string, unknown>): string | null {
  const changes = WRITING.includes(name);
  if (!READING.includes(name) && !(changes && write)) return changes ? '這個工作目錄只能讀，不能修改。' : '這個動作沒有開放。';
  const outside = '這在工作目錄外面，不能碰。';
  const at = name === 'Glob' || name === 'Grep' ? input['path'] ?? '.' : input['file_path'];
  if (typeof at !== 'string' || at.startsWith('~')) return outside;
  const ways = among(folders, at);
  if (!ways.length) return outside;
  const pattern = name === 'Glob' ? input['pattern'] : undefined;
  if (typeof pattern === 'string' && (isAbsolute(pattern) || pattern.startsWith('~') || pattern.split(/[\\/]/).includes('..'))) return outside;
  // Windows takes a name with dots or blanks after it for the same name
  if (changes && ways.some(({ way }) => way.split(/[\\/]/).some((x) => KEPT.includes(x.toLowerCase().replace(/[. ]+$/, ''))))) return '這是別的程式的設定，不能修改。';
  return null;
}

const NOBODY = '現在沒有人能回答，所以沒有做。不要換方法繞過，把想做的事寫在報告裡。';
/** What happens to a step before it is taken: it goes ahead, the user is asked, Claude Code's own check decides, or it is refused with a reason. */
export function gate(folders: string[], mode: Mode, name: string, input: Record<string, unknown>): 'go' | 'ask' | 'check' | { no: string } {
  if (name.startsWith('mcp__folder__') || name.startsWith('mcp__show__')) return 'go';
  if (RUNNING.includes(name)) {
    if (mode === 'plan') return { no: '現在只做計畫，不能執行指令。看 Git 紀錄用 git 工具，要執行的指令寫在計畫裡。' };
    // it would go on after the work is over
    if (input['run_in_background']) return { no: '不能在背景執行。直接執行，或寫在報告裡讓使用者自己做。' };
    return mode === 'auto' ? 'check' : 'ask';
  }
  const why = fence(folders, mode !== 'plan', name, input);
  return why ? { no: why } : mode === 'manual' && WRITING.includes(name) ? 'ask' : 'go';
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
  const folders = [job.cwd, ...(folder?.more ?? [])];
  const tools = folder ? [...READING, ...(folder.mode === 'plan' ? [] : [...WRITING, ...RUNNING])] : TOOLS[job.ability];
  const servers = { ...job.servers, ...(folder ? { folder: gitServer(folders) } : {}) };
  const own = Object.keys(servers).map((n) => `mcp__${n}__*`);
  const options: Options = {
    pathToClaudeCodeExecutable: job.claude,
    systemPrompt: job.system,
    cwd: job.cwd,
    ...(folder?.more.length ? { additionalDirectories: folder.more } : {}),
    abortController,
    // nothing from the user's own Claude Code setup comes along: no hooks, no connectors, no CLAUDE.md
    settingSources: [],
    strictMcpConfig: true,
    mcpServers: servers,
    tools: [...tools, ...(job.onAsk ? ['AskUserQuestion'] : [])],
    allowedTools: [...(folder ? [] : TOOLS[job.ability]), ...own],
    // the other modes are kept by the gate below, which is stricter about commands than Claude Code is
    permissionMode: folder?.mode === 'auto' ? 'auto' : 'default',
    // Claude Code lets some reading through without asking, so the gate stands before every single use
    ...(folder ? { hooks: {
      PreToolUse: [{ hooks: [async (e) => {
        // a failure here would count as leave, so it is made a refusal
        let way: ReturnType<typeof gate> = { no: '檢查不了這個動作，所以沒有做。' };
        try { if (e.hook_event_name === 'PreToolUse') way = gate(folders, folder.mode, e.tool_name, (e.tool_input ?? {}) as Record<string, unknown>); } catch (x) { console.error(x); }
        if (typeof way === 'object') return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: way.no } };
        return way === 'ask' ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask' } } : {};
      }] }],
      PostToolUse: [{ hooks: [async (e) => {
        const at = e.hook_event_name === 'PostToolUse' && WRITING.includes(e.tool_name) ? (e.tool_input as Record<string, unknown> | null)?.['file_path'] : null;
        const found = typeof at === 'string' ? among(folders, at)[0] : undefined;
        if (found?.way) job.onChanged?.(folders.length > 1 ? `${namesOf(folders)[folders.indexOf(found.folder)]}/${found.way}` : found.way);
        return {};
      }] }],
    } satisfies Options['hooks'] } : {}),
    // and nothing is let through that was not meant to be
    canUseTool: async (name, input, { signal }) => {
      if (name === 'AskUserQuestion' && job.onAsk) {
        const answers = await job.onAsk(input['questions'], signal);
        return answers ? { behavior: 'allow', updatedInput: { questions: input['questions'], answers } } : { behavior: 'deny', message: '使用者沒有回答。' };
      }
      const way = folder ? gate(folders, folder.mode, name, input) : { no: '這個動作沒有開放。' };
      if (typeof way === 'object') return { behavior: 'deny', message: way.no };
      // in this mode nobody is asked, so what the check does not let through stays undone
      if (way === 'check') return { behavior: 'deny', message: '安全檢查沒有放行，所以沒有做。不要換方法繞過，寫在報告裡。' };
      if (way === 'ask') {
        const said = job.onAllow ? await job.onAllow({ kind: RUNNING.includes(name) ? 'run' : 'edit', tool: name, input }, signal) : NOBODY;
        if (said !== true) return { behavior: 'deny', message: said };
      }
      return { behavior: 'allow', updatedInput: input };
    },
    includePartialMessages: !!job.onText,
    persistSession: !!job.keep,
    maxTurns: folder ? 120 : 40,
    env: { ...process.env, MCP_TOOL_TIMEOUT: PATIENCE, CLAUDE_CODE_STREAM_CLOSE_TIMEOUT: PATIENCE, CLAUDE_AGENT_SDK_CLIENT_APP: 'desktop-tools', ...(folder ? { CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1', CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR: '1' } : {}) },
    stderr: (s) => { stderr = (stderr + s).slice(-2000); },
    ...(job.model === 'auto' ? {} : { model: job.model }),
    // a step the model does not have becomes the next one below it
    ...(job.effort === 'auto' ? {} : { effort: job.effort }),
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
      // Claude Code falls back to another mode by itself where this one cannot be had
      if (m.type === 'system' && m.subtype === 'init' && folder?.mode === 'auto' && m.permissionMode !== 'auto') { problem = { code: 'no_auto_mode', detail: '' }; stop(); break; }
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
        if (folder?.mode === 'auto' && m.permission_denials.some((d) => d.auto_mode_unchecked === 'no_check_in_session')) problem = { code: 'no_auto_mode', detail: '' };
        else if (m.subtype !== 'success') problem ??= { code: m.subtype, detail: m.errors.join('\n') };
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

/** Asks Claude Code how much of the plan is used. Nothing is said to Claude, so asking uses nothing up. */
export async function askUsage(claude: string, cwd: string): Promise<unknown> {
  const abortController = new AbortController();
  const { signal } = abortController;
  const over = new Promise<never>((_, no) => signal.addEventListener('abort', () => no(new Error('Claude Code took too long')), { once: true }));
  over.catch(() => { /* seen below, or no longer of interest */ });
  const timer = setTimeout(() => abortController.abort(), 30_000);
  // a talk in which nothing is ever said
  async function* silence(): AsyncGenerator<SDKUserMessage> { await over.catch(() => {}); }
  const q = query({ prompt: silence(), options: {
    pathToClaudeCodeExecutable: claude, cwd, abortController, settingSources: [], strictMcpConfig: true, tools: [], persistSession: false,
    env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: 'desktop-tools' },
  } });
  try {
    return await Promise.race([q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true }), over]);
  } finally {
    clearTimeout(timer);
    q.close();
    abortController.abort();
  }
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

const TRAIT = {
  name: z.string().min(1).describe('名稱，2 到 4 個字最好，最多 12 個字，不能和別的子機器人一樣'),
  skill: z.string().min(1).describe('專長，一句話，40 個字以內。你之後靠這個決定交給誰'),
  style: z.string().describe('做事方式和語氣，一到三句具體的要求，例如「先列三個選項再推薦一個，價格用台幣」'),
  ability: z.enum(['think', 'web']).describe('think 只靠想；web 能上網查'),
};
const NEW_BOT = { ...TRAIT, folder: z.boolean().optional().describe('要看或改使用者電腦裡的檔案時填 true。這種的不能上網') };
const OTHER_BOT = { name: TRAIT.name.optional(), skill: TRAIT.skill.optional(), style: TRAIT.style.optional(), ability: TRAIT.ability.optional() };
export type NewBot = z.infer<z.ZodObject<typeof NEW_BOT>>;
export type OtherBot = z.infer<z.ZodObject<typeof OTHER_BOT>> & { bot: string };

const REMIND = {
  what: z.string().min(1).describe('要提醒的事，幾個字，例如「關火」'),
  say: z.string().min(1).describe('時間到時你要對使用者說的一句話，用你的語氣，30 個字以內、純文字、不加心情標記，也不要寫出幾點，因為使用者可能會改時間，例如「時間到了，該關火囉！」'),
  minutes: z.number().positive().optional().describe('幾分鐘後。使用者說多久以後時用，半分鐘是 0.5，兩小時是 120'),
  time: z.string().optional().describe('幾點，HH:MM，24 小時制。使用者說幾點時用'),
  date: z.string().optional().describe('哪一天，YYYY-MM-DD，和 time 一起用。沒給就是下一次到那個時間'),
};

/** What she can do in this program. */
export const deskServer = (names: string[], does: { /** Only when she may use the web herself. */ show?: (all: ShowWish[]) => Promise<string>; remind: (w: RemindWish) => string; unremind: (id: string) => string; assign: (jobs: Handed[]) => Promise<string>; schedule: (w: Wish) => Promise<string>; pause: (id: string) => string; addBot: (w: NewBot) => Promise<string>; changeBot: (w: OtherBot) => Promise<string> }): McpServerConfig => {
  const said = (text: string) => ({ content: [{ type: 'text' as const, text }] });
  const who = `子機器人的名字：${names.join('、')}`;
  return createSdkMcpServer({
    name: 'desk', version: '1.0.0', alwaysLoad: true,
    tools: [
      tool('remind', '到時間提醒使用者一件事，只提醒一次。馬上就設好，不用先問。', REMIND, async (a) => said(does.remind(a))),
      tool('cancel_reminder', '取消一個還沒到的提醒。', { id: z.string() }, async (a) => said(does.unremind(a.id))),
      ...(does.show ? [showTool('web', does.show)] : []),
      tool('add_bot', '新增一個子機器人。會先拿給使用者看，他同意才算數。一次一個。', NEW_BOT, async (a) => said(await does.addBot(a))),
      // the rest is done by helpers
      ...(names.length ? [
      tool('assign', '把工作交給子機器人。可以一次交給好幾個，它們同時進行，全部做完才會回報告。',
        { jobs: z.array(z.object({ bot: z.string().describe(who), task: z.string().describe('完整的工作內容，要能單獨看懂') })).min(1).max(MAX_BOTS) },
        async (a) => said(await does.assign(a.jobs))),
      tool('schedule', '新增排程，或改現有的排程：到時間由子機器人自動做。會先拿給使用者看，他同意才算數。一次一個。', { ...WISH, bot: z.string().describe(who) }, async (a) => said(await does.schedule(a))),
      tool('change_bot', '改現有子機器人的名稱、專長、做事方式或能做什麼，只給要改的。會先拿給使用者看，他同意才算數。一次一個。', { bot: z.string().describe(who), ...OTHER_BOT }, async (a) => said(await does.changeBot(a))),
      tool('pause_schedule', '停掉一個現有的排程。', { id: z.string() }, async (a) => said(does.pause(a.id))),
      ] : []),
    ],
  });
};
