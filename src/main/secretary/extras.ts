import { query, type SDKUserMessage, type SettingSource } from '@anthropic-ai/claude-agent-sdk';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { counted, readMcps, readPlugins, readSkills, unsure, type Extras } from '../../shared/extras';
import { namesOf } from '../../shared/secretary';

/** How long servers may take to connect. One that is slower is told as still connecting. */
const PATIENCE = 12_000;
const AT_ONCE = 3;
const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });
const json = (path: string): unknown => { try { return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };

/** Opens Claude Code with the user's own setup and asks what is there. Nothing is said to Claude, so it uses nothing up. */
async function look(claude: string, cwd: string, settingSources: SettingSource[]): Promise<{ skills: unknown; mcps: unknown }> {
  const abortController = new AbortController();
  const { signal } = abortController;
  const over = new Promise<never>((_, no) => signal.addEventListener('abort', () => no(new Error('Claude Code took too long')), { once: true }));
  over.catch(() => { /* seen below, or no longer of interest */ });
  const timer = setTimeout(() => abortController.abort(), 45_000);
  async function* silence(): AsyncGenerator<SDKUserMessage> { await over.catch(() => {}); }
  const q = query({ prompt: silence(), options: {
    pathToClaudeCodeExecutable: claude, cwd, abortController, settingSources, tools: [], persistSession: false,
    // looking must not set off what the user has tied to the start of a talk
    settings: { disableAllHooks: true }, settingsDelivery: 'argv',
    env: { ...process.env, CLAUDE_AGENT_SDK_CLIENT_APP: 'desktop-tools' },
  } });
  const ask = async () => {
    // this list also has those that only the user can call, which reloadSkills leaves out
    const skills = await q.supportedCommands();
    const until = Date.now() + PATIENCE;
    let mcps = await q.mcpServerStatus();
    while (mcps.some((m) => m.status === 'pending') && Date.now() < until && !signal.aborted) { await wait(400); mcps = await q.mcpServerStatus(); }
    return { skills, mcps };
  };
  try {
    return await Promise.race([ask(), over]);
  } finally {
    clearTimeout(timer);
    q.close();
    abortController.abort();
  }
}

const plugins = (claude: string, cwd: string): Promise<unknown> => new Promise((done, no) => {
  execFile(claude, ['plugin', 'list', '--json'], { cwd, timeout: 25_000, windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }, (error, out) => {
    try { if (error) throw error; done(JSON.parse(out.slice(out.indexOf('[')))); } catch (e) { no(e); }
  });
});

/** What is set up for every project, and what the given folders have of their own. */
export async function askExtras(claude: string, room: string, folders: string[]): Promise<Omit<Extras, 'busy' | 'at' | 'failed'>> {
  const missed: string[] = [];
  const [main, listed] = await Promise.all([
    look(claude, room, ['user']),
    plugins(claude, room).catch((e: unknown) => { console.error(e); missed.push('Plugin 清單'); return []; }),
  ]);
  const known = readPlugins(listed, (path) => { const a = path ? json(join(path, '.claude-plugin', 'plugin.json')) : null; return a && typeof a === 'object' && 'description' in a && typeof a.description === 'string' ? a.description : ''; });
  // the longest first, so that one name does not take what belongs to a longer one
  const names = [...new Set(known.map((p) => p.name))].sort((a, b) => b.length - a.length);
  const mcps = readMcps(main.mcps, names, null);
  const skills = readSkills(main.skills, names, null);
  const called = namesOf(folders);
  const found = folders.map((): { mcps: typeof mcps; skills: typeof skills } => ({ mcps: [], skills: [] }));
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let i = next++; i < folders.length; i = next++) {
      const folder = folders[i]!;
      const name = called[i]!;
      try {
        if (!existsSync(folder)) throw new Error('folder is gone');
        const own = await look(claude, folder, ['project', 'local']);
        const its = readMcps(own.mcps, names, name);
        found[i] = { mcps: [...its, ...unsure(json(join(folder, '.mcp.json')), its, name)], skills: readSkills(own.skills, names, name) };
      } catch (e) { console.error(e); missed.push(`${name} 目錄`); }
    }
  }));
  for (const f of found) { mcps.push(...f.mcps); skills.push(...f.skills); }
  return { mcps, skills, plugins: counted(known, mcps, skills), missed };
}
