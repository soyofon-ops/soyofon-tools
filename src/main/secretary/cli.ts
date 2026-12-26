import { execFile } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { posix, win32 } from 'node:path';

/** Where Claude Code usually is, best guess first. It is the user's own installation: this program carries none. */
export function candidates(platform: NodeJS.Platform, env: Record<string, string | undefined>, home: string): string[] {
  if (platform === 'win32') {
    const { join } = win32;
    const path = (env['Path'] ?? env['PATH'] ?? '').split(';').filter(Boolean).map((d) => join(d.replaceAll('"', ''), 'claude.exe'));
    const roaming = env['APPDATA'] ?? join(home, 'AppData', 'Roaming');
    const local = env['LOCALAPPDATA'] ?? join(home, 'AppData', 'Local');
    return [...new Set([
      join(home, '.local', 'bin', 'claude.exe'), ...path,
      join(local, 'Microsoft', 'WinGet', 'Links', 'claude.exe'),
      join(roaming, 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'),
    ])];
  }
  const { join } = posix;
  const path = (env['PATH'] ?? '').split(':').filter(Boolean).map((d) => join(d, 'claude'));
  // programs opened from the Finder do not get the terminal's PATH
  return [...new Set([join(home, '.local', 'bin', 'claude'), ...path, '/opt/homebrew/bin/claude', '/usr/local/bin/claude'])];
}

const isFile = (p: string) => { try { return existsSync(p) && statSync(p).isFile(); } catch { return false; } };

export const findClaude = (chosen: string | null, home: string): string | null => (chosen && isFile(chosen) ? chosen : candidates(process.platform, process.env, home).find(isFile) ?? null);

export type Account = { in: true; words: string } | { in: false } | { in: null; note: string };

/** Asks Claude Code itself whether it is signed in. The program never opens the file the sign-in is kept in. */
export function account(claude: string): Promise<Account> {
  return new Promise((done) => {
    execFile(claude, ['auth', 'status'], { timeout: 25_000, windowsHide: true, encoding: 'utf8' }, (error, out) => {
      let a: Record<string, unknown> | null = null;
      try { a = JSON.parse(out.slice(out.indexOf('{'))) as Record<string, unknown>; } catch { /* not the answer we know */ }
      if (a) {
        const method = a['authMethod'];
        if (method === 'none' || a['loggedIn'] === false) return done({ in: false });
        const words = method === 'claude.ai' || method === 'oauth_token' ? '用你的 Claude 帳號' : method === 'api_key' || method === 'api_key_helper' ? '用 API 金鑰（按量計費）' : method === 'third_party' ? '用第三方平台的帳號' : '已登入';
        return done({ in: true, words });
      }
      if (!error) return done({ in: true, words: '已登入' });
      if (error.code === 1) return done({ in: false });
      done({ in: null, note: error.killed ? 'Claude Code 太久沒有回應。' : 'Claude Code 打不開，可能要更新或重新安裝。' });
    });
  });
}
