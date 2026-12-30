import { createSdkMcpServer, tool, type McpServerConfig } from '@anthropic-ai/claude-agent-sdk';
import { net } from 'electron';
import { readFileSync, statSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { z } from 'zod';
import { MAX_PICTURES, measure, MOST_BYTES, pictureOf } from '../../shared/pictures';
import { among } from './folder';

/** One picture as it is asked for: from the web, or from a working folder. */
export interface ShowWish { what: string; url?: string; page?: string; file?: string }
/** What was found, not yet kept. */
export interface Found { data: Uint8Array; web?: string; path?: string }
/** Something that went wrong, in words for Claude. */
export class NoPicture extends Error {}

const PATIENCE = 20_000;
const HOPS = 5;

/** Addresses come out of web pages, so they may only lead to the open web: encrypted, and never into this computer or the home network. */
export function open(address: string): URL {
  let u: URL;
  try { u = new URL(address); } catch { throw new NoPicture('這不是網址。'); }
  if (u.protocol !== 'https:') throw new NoPicture('只能用 https 的網址。');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.username || u.password || u.port || !host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[') || /\.(localhost|local|lan|internal|home|arpa)$/.test(host)) throw new NoPicture('這個網址不能用。');
  return u;
}

export interface Got { type: string; data: Uint8Array; url: string }
/** Fetches one address without cookies. Each address it is sent on to is checked like the first. */
export function get(address: string, signal: AbortSignal): Promise<Got> {
  return new Promise((ok, no) => {
    let url = open(address).href;
    const req = net.request({ url, redirect: 'manual', credentials: 'omit' });
    let hops = 0;
    let over = false;
    const end = (f: () => void) => { if (over) return; over = true; clearTimeout(timer); signal.removeEventListener('abort', gone); f(); };
    const fail = (why: string) => end(() => { req.abort(); no(new NoPicture(why)); });
    const gone = () => fail('停下來了。');
    const timer = setTimeout(() => fail('網站太久沒有回應。'), PATIENCE);
    if (signal.aborted) { gone(); return; }
    signal.addEventListener('abort', gone, { once: true });
    req.on('redirect', (_status, _method, to) => {
      try { if (++hops > HOPS) throw new NoPicture('網址一直轉來轉去。'); url = open(to).href; } catch (e) { fail((e as Error).message); return; }
      req.followRedirect();
    });
    req.on('error', () => fail('連不上這個網站。'));
    req.on('response', (res) => {
      if (res.statusCode !== 200) { fail(`網站不給這張圖（${res.statusCode}）。`); return; }
      const parts: Buffer[] = [];
      let size = 0;
      res.on('data', (b) => { size += b.length; if (size > MOST_BYTES) fail('圖太大了。'); else parts.push(b); });
      res.on('error', () => fail('下載到一半斷了。'));
      res.on('aborted', () => fail('下載到一半斷了。'));
      res.on('end', () => end(() => ok({ type: String([res.headers['content-type']].flat()[0] ?? ''), data: new Uint8Array(Buffer.concat(parts)), url })));
    });
    req.end();
  });
}

/** A picture from the web. The address of a page gives the picture that page puts forward. */
export async function fromWeb(w: ShowWish, signal: AbortSignal, fetch: typeof get = get): Promise<Found> {
  let got = await fetch(w.url!, signal);
  let page = w.page;
  if (!measure(got.data) && /html/i.test(got.type)) {
    const at = pictureOf(new TextDecoder().decode(got.data), got.url);
    if (!at) throw new NoPicture('這是網頁，裡面沒有代表圖。給圖片本身的網址。');
    page ??= got.url;
    got = await fetch(at, signal);
  }
  let web = got.url;
  if (page) try { const u = new URL(page); if (/^https?:$/.test(u.protocol)) web = u.href; } catch { /* the picture's own address will do */ }
  return { data: got.data, web };
}

/** A picture out of a working folder. */
export function fromFolder(folders: string[], file: string): Found {
  const found = among(folders, file)[0];
  if (!found?.way) throw new NoPicture('這在工作目錄外面，不能拿。');
  const { folder, way } = found;
  const at = join(folder, way);
  let size = 0;
  try { const s = statSync(at); if (!s.isFile()) throw new Error('no file'); size = s.size; } catch { throw new NoPicture('沒有這個檔案。'); }
  if (size > MOST_BYTES) throw new NoPicture('圖太大了。');
  return { data: new Uint8Array(readFileSync(at)), path: [basename(folder), ...way.split(sep)].join('／') };
}

const WHAT = z.string().min(1).describe('這張圖是什麼，12 個字以內，會寫在圖下面');
const WEB = z.object({ what: WHAT, url: z.string().describe('圖片本身的網址，https 開頭。只找得到網頁時就給網頁的網址，會用那一頁的代表圖'), page: z.string().optional().describe('圖片所在網頁的網址，當作出處') });
const FILE = z.object({ what: WHAT, file: z.string().describe('工作目錄裡的圖檔，寫相對路徑；有好幾個目錄時，不在主要目錄的寫完整路徑') });

/** The tool that puts pictures in front of the user. From a working folder nothing is fetched, so that nothing in there can leak through an address. */
export const showTool = (kind: 'web' | 'folder', show: (all: ShowWish[]) => Promise<string>) => tool('show_picture',
  `把圖直接貼給使用者看，一次回覆最多 ${MAX_PICTURES} 張，會排在回覆的最後。格式是 JPG、PNG、WebP、GIF。${kind === 'web' ? '圖從網路上抓，只用真的查到的網址，不要自己編。' : '圖從工作目錄拿。'}`,
  { pictures: z.array(kind === 'web' ? WEB : FILE).min(1).max(MAX_PICTURES) },
  async (a) => ({ content: [{ type: 'text' as const, text: await show(a.pictures as ShowWish[]) }] }));
export const showServer = (kind: 'web' | 'folder', show: (all: ShowWish[]) => Promise<string>): McpServerConfig => createSdkMcpServer({ name: 'show', version: '1.0.0', alwaysLoad: true, tools: [showTool(kind, show)] });
