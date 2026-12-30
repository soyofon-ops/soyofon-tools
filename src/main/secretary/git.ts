import { createSdkMcpServer, tool, type McpServerConfig } from '@anthropic-ai/claude-agent-sdk';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { git, gitPlaces } from '../github';
import { among, inside, within } from './folder';

const LOOK = {
  what: z.enum(['status', 'log', 'diff', 'show', 'branches', 'blame']).describe('status 目前的分支和還沒提交的檔案、log 提交紀錄、diff 差異、show 一個提交的內容、branches 所有分支、blame 每一行是誰改的'),
  ref: z.string().optional().describe('分支、標籤、提交編號，或 main..dev 這樣的範圍。log、diff、show、blame 用'),
  path: z.string().optional().describe('只看這個檔案或子目錄。blame 一定要填'),
  staged: z.boolean().optional().describe('diff 時只看已經 git add 的'),
  count: z.number().int().min(1).max(200).optional().describe('log 要幾筆，預設 20'),
};
export type Look = z.infer<z.ZodObject<typeof LOOK>>;

/** What Git is started with, or why it is not. Every word is put together here, so there is no way to change anything with it. */
export function gitArgs(folder: string, l: Look): string[] | string {
  const { what, ref } = l;
  // with a colon a single file can be named, also one outside the folder
  if (ref !== undefined && !/^[^-\s:][^\s:]*$/.test(ref)) return 'ref 只能是分支、標籤、提交編號或範圍。';
  if (l.path !== undefined && !within(folder, l.path)) return '這在工作目錄外面，不能碰。';
  if (what === 'blame' && !l.path) return 'blame 要填 path。';
  const plain = ['--no-ext-diff', '--no-textconv'];
  const at = ref === undefined ? [] : [ref];
  const only = ['--', l.path ?? '.'];
  const rest = {
    status: ['status', '--short', '--branch', ...only],
    log: ['log', `-n${l.count ?? 20}`, '--date=short', '--format=%h %ad %an%d %s', ...at, ...only],
    diff: ['diff', ...plain, ...(l.staged ? ['--cached'] : []), ...at, ...only],
    show: ['show', ...plain, '--stat', '--patch', ...(ref === undefined ? ['HEAD'] : at), ...only],
    branches: ['branch', '--all', '-vv'],
    blame: ['blame', '--date=short', '--no-textconv', ...at, ...only],
  }[what];
  return ['--no-pager', '--literal-pathspecs', '-c', 'core.fsmonitor=false', '-c', 'core.quotePath=false', '-c', 'log.showSignature=false', '-c', 'color.ui=false', ...rest];
}

const MOST = 60_000;
export async function look(folder: string, l: Look): Promise<string> {
  const args = gitArgs(folder, l);
  if (typeof args === 'string') return args;
  const exe = gitPlaces(process.platform, process.env).find((p) => existsSync(p));
  if (!exe) return '這台電腦找不到 Git。';
  // looking neither takes a lock nor fetches what is missing
  const said = await git(exe, args, false, 1, { cwd: folder, env: { GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1' } });
  if (said.code) return /not a git repository/i.test(said.err) ? '這個工作目錄不是 Git 專案。' : `Git 沒有做成：${said.err.trim().slice(0, 1000)}`;
  const text = said.out.toString('utf8').trim();
  return text.length > MOST ? `${text.slice(0, MOST)}\n（後面太長，省略了。用 path 或 count 縮小範圍）` : text || '（沒有內容）';
}

const WHERE = z.string().optional().describe('看哪一個工作目錄，寫完整路徑。不填就是主要的，或 path 所在的那個');
/** The folder that is meant and what to look at there, or why not. */
export function lookAt(folders: string[], { dir, ...l }: Look & { dir?: string }): { folder: string; look: Look } | string {
  const found = dir !== undefined ? folders.find((f) => inside(f, resolve(folders[0]!, dir)) === '') : undefined;
  if (dir !== undefined && !found) return `dir 只能是這些目錄：${folders.join('、')}`;
  if (found || l.path === undefined) return { folder: found ?? folders[0]!, look: l };
  const at = among(folders, l.path)[0];
  // the main one is asked with the words as they are
  return !at || at.folder === folders[0] ? { folder: folders[0]!, look: l } : { folder: at.folder, look: { ...l, path: at.way || '.' } };
}

/** The tool every helper with a working folder has. */
export const gitServer = (folders: string[]): McpServerConfig => createSdkMcpServer({
  name: 'folder', version: '1.0.0', alwaysLoad: true,
  tools: [tool('git', '看工作目錄的 Git 狀態、紀錄、差異和分支。只能看，不會改任何東西，不用使用者同意。', folders.length > 1 ? { ...LOOK, dir: WHERE } : LOOK, async (a) => {
    const at = lookAt(folders, a);
    return { content: [{ type: 'text' as const, text: typeof at === 'string' ? at : await look(at.folder, at.look) }] };
  })],
});
