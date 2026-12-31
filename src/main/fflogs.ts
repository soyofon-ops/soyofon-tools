import { app, net, safeStorage } from 'electron';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { EVENTS_QUERY, FIGHT_QUERY, readAddress, readFight, readFights, REPORT_QUERY } from '../shared/mitigation/fflogs';
import type { Answer, Pulled, Report } from '../shared/mitigation/types';
import { writeJson } from './store';

export const KEY_PAGE = 'https://www.fflogs.com/api/clients/';
const TOKEN = 'https://www.fflogs.com/oauth/token';
const API = 'https://www.fflogs.com/api/v2/client';
/** Of 10,000 events each. A whole fight fits in a few. */
const MOST_PAGES = 40;

interface Key { id: string; secret: string }
const path = () => join(app.getPath('userData'), 'fflogs.json');

/** Undefined until the file was looked at. */
let key: Key | null | undefined;
let token: { value: string; until: number } | null = null;

class Trouble extends Error { constructor(message: string, readonly key = false) { super(message); } }

function load(): Key | null {
  if (key !== undefined) return key;
  key = null;
  try {
    const raw = JSON.parse(readFileSync(path(), 'utf8')) as { id: string; secret: string };
    const secret = safeStorage.decryptString(Buffer.from(raw.secret, 'base64'));
    if (typeof raw.id === 'string' && secret) key = { id: raw.id, secret };
  } catch { /* none yet, or from another computer: it is asked for again */ }
  return key;
}

/** Only whether there is one. Opening it can make a Mac ask for the keychain, which has to wait until it is needed. */
export function connected(): boolean {
  if (key !== undefined) return !!key;
  try { return typeof (JSON.parse(readFileSync(path(), 'utf8')) as { secret?: unknown }).secret === 'string'; } catch { return false; }
}

export function forget(): void {
  key = null;
  token = null;
  rmSync(path(), { force: true });
}

async function ask(url: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> | null }> {
  let r: Response;
  try { r = await net.fetch(url, { ...init, signal: AbortSignal.timeout(45_000) }); } catch { throw new Trouble('連不到 FFLogs。請確認網路，再試一次。'); }
  if (r.status === 429) throw new Trouble('這一小時向 FFLogs 讀太多次了，請晚一點再試。');
  if (r.status >= 500) throw new Trouble('FFLogs 現在沒有回應，請晚一點再試。');
  return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> | null };
}

async function fetchToken(k: Key): Promise<string> {
  const { status, body } = await ask(TOKEN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${Buffer.from(`${k.id}:${k.secret}`).toString('base64')}` }, body: 'grant_type=client_credentials' });
  const value = body?.['access_token'];
  if (status !== 200 || typeof value !== 'string') throw new Trouble('FFLogs 不收這組金鑰。請確認兩段代碼都貼完整。', true);
  token = { value, until: Date.now() + (Number(body?.['expires_in']) || 3600) * 1000 - 60_000 };
  return value;
}

async function query(text: string, variables: Record<string, unknown>): Promise<Record<string, unknown>> {
  const k = load();
  if (!k) throw new Trouble('還沒連接 FFLogs。', true);
  const pass = token && token.until > Date.now() ? token.value : await fetchToken(k);
  const { status, body } = await ask(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${pass}` }, body: JSON.stringify({ query: text, variables }) });
  if (status === 401) { token = null; throw new Trouble('FFLogs 不收這組金鑰了，請換一組。', true); }
  const report = (body as { data?: { reportData?: { report?: unknown } } } | null)?.data?.reportData?.report;
  if (report && typeof report === 'object') return report as Record<string, unknown>;
  const why = (body as { errors?: { message?: string }[] } | null)?.errors?.[0]?.message ?? '';
  if (!why || /permission|exist|private|not found/i.test(why)) throw new Trouble('找不到這份報告，或它是私人的。這裡只能讀公開的紀錄。');
  console.error('fflogs', status, why);
  throw new Trouble(`FFLogs 沒有給資料：${why.slice(0, 120)}`);
}

async function events(what: 'casts' | 'damage', at: { code: string; fight: number; start: number; end: number }): Promise<unknown[]> {
  const out: unknown[] = [];
  let start: number | null = at.start;
  for (let i = 0; start !== null; i++) {
    if (i === MOST_PAGES) throw new Trouble('這一場的紀錄太長，讀不完。');
    const page = (await query(EVENTS_QUERY(what), { ...at, start }))['events'] as { data?: unknown; nextPageTimestamp?: unknown } | null;
    if (Array.isArray(page?.data)) out.push(...(page.data as unknown[]));
    const next: unknown = page?.nextPageTimestamp;
    start = typeof next === 'number' && next > start ? next : null;
  }
  return out;
}

async function answer<T>(work: () => Promise<T>): Promise<Answer<T>> {
  try { return { ok: true, value: await work() }; } catch (e) {
    if (e instanceof Trouble) return { ok: false, error: e.message, ...(e.key ? { key: true } : {}) };
    console.error('fflogs', e);
    return { ok: false, error: '讀到的資料看不懂，沒有匯入。' };
  }
}

/** Tries the key before it is kept. What comes back says whether it could be kept beyond this run. */
export const connect = (id: unknown, secret: unknown): Promise<Answer<{ kept: boolean }>> => answer(async () => {
  if (typeof id !== 'string' || typeof secret !== 'string' || !id.trim() || !secret.trim() || id.length + secret.length > 500) throw new Trouble('兩段代碼都要填。', true);
  const next = { id: id.trim(), secret: secret.trim() };
  await fetchToken(next);
  key = next;
  // never written down in plain text
  const kept = safeStorage.isEncryptionAvailable();
  if (kept) writeJson(path(), { id: next.id, secret: safeStorage.encryptString(next.secret).toString('base64') }); else rmSync(path(), { force: true });
  return { kept };
});

export const read = (address: unknown): Promise<Answer<Report>> => answer(async () => {
  const at = typeof address === 'string' ? readAddress(address) : null;
  if (!at) throw new Trouble('這不是 FFLogs 的報告網址。網址裡要有 fflogs.com/reports/ 和報告代碼。');
  const report = await query(REPORT_QUERY, { code: at.code });
  const fights = readFights(report);
  if (!fights.length) throw new Trouble('這份報告裡沒有打王的紀錄。');
  const wanted = at.fight === 'last' ? fights.at(-1)!.id : fights.find((f) => f.id === at.fight)?.id ?? null;
  return { code: at.code, title: String(report['title'] ?? ''), fights, wanted };
});

export const pull = (code: unknown, fight: unknown): Promise<Answer<Pulled>> => answer(async () => {
  if (typeof code !== 'string' || !/^(a:)?[A-Za-z0-9]{10,24}$/.test(code) || typeof fight !== 'number') throw new Trouble('沒有這一場。');
  const report = await query(FIGHT_QUERY, { code });
  const f = (report['fights'] as { id: number; startTime: number; endTime: number }[]).find((x) => x.id === fight);
  if (!f) throw new Trouble('報告裡沒有這一場。');
  const at = { code, fight, start: f.startTime, end: f.endTime };
  const [casts, damage] = await Promise.all([events('casts', at), events('damage', at)]);
  const out = readFight(report, fight, casts, damage);
  if (!out.people.length) throw new Trouble('這一場裡沒有認得的職業。');
  return out;
});
