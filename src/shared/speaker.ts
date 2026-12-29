import { mouthAt } from './figure';
import type { Work } from './secretary';

export type WorkLine = Pick<Work, 'name' | 'doing' | 'state'>;

/** What the bubble beside her holds. A question brings its own data. */
export type Bubble =
  | { kind: 'none' | 'think' | 'ask' }
  | { kind: 'say'; text: string; /** Another page follows. */ more: boolean; /** The rest is only in the talk window. */ cut: boolean; /** Files of the pictures below the words. */ pictures?: string[] }
  | { kind: 'works'; works: WorkLine[] };

/** What is spoken: without the marks of written text. */
export const spoken = (s: string): string => s
  .replace(/```[\s\S]*?(```|$)/g, '（程式碼在對話視窗）\n').replace(/^[ \t]*\|?[ \t:|-]+\|[ \t:|-]*(\n|$)/gm, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/https?:\/\/([^\s/]+)\S*/g, '$1').replace(/^[ \t]*(#{1,6}|[-*]|\d+\.)[ \t]+/gm, '').replace(/^[ \t]*\|(.*)\|[ \t]*$/gm, (_, r: string) => r.split('|').map((c) => c.trim()).join('　'))
  .replace(/[*_`]/g, '').replace(/\n{2,}/g, '\n').trimStart();

const LINE = 17;
const LINES = 5;
const wide = (c: string) => (/[\u0000-\u02ff]/.test(c) ? 0.55 : 1);

/** Cuts a text to what fits in the bubble. A page that is full never changes when more text comes. */
export function pagesOf(text: string): string[] {
  const all = [...text];
  const out: string[] = [];
  let start = 0;
  while (start < all.length) {
    let [line, used, i] = [1, 0, start];
    let [end, pause] = [-1, -1];
    for (; i < all.length; i++) {
      const c = all[i]!;
      if (c === '\n') { line++; used = 0; } else { used += wide(c); if (used > LINE) { line++; used = wide(c); } }
      if (line > LINES) break;
      if (/[。！？!?；\n]/.test(c)) end = i + 1; else if (/[，、,：: ]/.test(c)) pause = i + 1;
    }
    if (i >= all.length) { out.push(all.slice(start).join('')); break; }
    const least = start + (i - start) * 0.4;
    // closing marks stay with their sentence
    let cut = end > least ? end : pause > least ? pause : i;
    while (cut < i && /[」』）)"']/.test(all[cut]!)) cut++;
    out.push(all.slice(start, cut).join('').trimEnd());
    start = cut;
    while (start < all.length && /\s/.test(all[start]!)) start++;
  }
  return out;
}

const SPEED = 22;
const MOST = 6;
export const REST = '後面還有一些，點這裡看全文。';

/** Decides from moment to moment what stands in the bubble and how far her mouth is open. */
export class Speaker {
  /** The pointer rests on the bubble, so nothing turns over by itself. */
  hold = false;
  /** The last page stays, because an answer to it is being typed. */
  private stays = false;
  private texts: string[][] = [];
  private part = 0;
  private page = 0;
  private at = 0;
  private wait = 0;
  private busy = false;
  private ask = '';
  private talk = 0;
  private works: WorkLine[] = [];
  private over = true;
  private shown: string[] = [];

  /** A new answer begins. */
  begin(): void { this.clear(); this.busy = true; this.over = false; }
  end(): void { if (this.shown.length && !this.texts.length) this.say(['圖在這裡。']); this.busy = false; this.wait = 0; this.works = []; this.ask = ''; }
  clear(): void { this.shown = []; this.texts = []; this.part = 0; this.page = 0; this.at = 0; this.wait = 0; this.works = []; this.ask = ''; this.busy = false; this.over = true; }

  /** Everything she has said in this answer so far, in the pieces between questions and work. */
  say(texts: string[]): void {
    this.texts = texts.map(spoken).filter((t) => t.trim()).map((t) => { const p = pagesOf(t); return p.length > MOST ? [...p.slice(0, MOST - 1), REST] : p; });
    if (this.texts.length) this.over = false;
  }
  question(text: string | null): void { this.ask = text ?? ''; this.talk = Math.min(3, this.ask.length / SPEED); }
  /** They stand under her last words, once the answer is whole. */
  pictures(files: string[]): void { this.shown = files; }
  work(works: WorkLine[]): void { this.works = works; }

  stay(on: boolean): void { this.stays = on; if (!on) this.wait = 0; }

  /** The bubble was clicked. False when there is nothing left to turn to. */
  next(): boolean {
    const p = this.texts[this.part]?.[this.page] ?? '';
    if (p === REST) return false;
    if (this.at < p.length) { this.at = p.length; return true; }
    return this.turn();
  }

  private turn(): boolean {
    if (this.page + 1 < (this.texts[this.part]?.length ?? 0)) this.page++;
    else if (this.part + 1 < this.texts.length) { this.part++; this.page = 0; } else return false;
    this.at = 0;
    this.wait = 0;
    return true;
  }

  tick(dt: number): { bubble: Bubble; mouth: number; finished: boolean } {
    const still = { mouth: 0, finished: false };
    const p = this.texts[this.part]?.[this.page] ?? '';
    const pages = this.texts[this.part]?.length ?? 0;
    const more = this.page + 1 < pages || this.part + 1 < this.texts.length;
    const say = (): Bubble => ({ kind: 'say', text: p.slice(0, Math.floor(this.at)), more: more && p !== REST, cut: p === REST, ...(this.shown.length && !this.busy && !more && this.at >= p.length ? { pictures: this.shown } : {}) });
    if (this.at < p.length) {
      this.at = Math.min(p.length, this.at + dt * SPEED);
      this.wait = 0;
      const n = Math.min(p.length - 1, Math.floor(this.at));
      return { bubble: say(), mouth: mouthAt(p[n] ?? '', n), finished: false };
    }
    if (!this.hold) this.wait += dt;
    const pressing = !!this.ask || this.works.some((w) => w.state === 'working' || w.state === 'waiting');
    // time to read it, which is shorter when something is waiting behind it
    const read = pressing ? 1 : 1.2 + p.length * 0.07;
    if (more) { if (this.wait > read) this.turn(); return { bubble: say(), ...still }; }
    if (this.ask) {
      this.talk = Math.max(0, this.talk - dt);
      const n = Math.floor(this.talk * SPEED);
      return { bubble: { kind: 'ask' }, mouth: this.talk > 0 ? mouthAt(this.ask[n] ?? '', n) : 0, finished: false };
    }
    if (p && this.wait < 1.4) return { bubble: say(), ...still };
    if (this.works.some((w) => w.state === 'working' || w.state === 'waiting')) return { bubble: { kind: 'works', works: this.works }, ...still };
    if (this.busy) return { bubble: { kind: 'think' }, ...still };
    if (p && (this.stays || this.wait < 4 + Math.min(12, p.length * 0.09) + (this.shown.length ? 6 : 0))) return { bubble: say(), ...still };
    const finished = !this.over;
    if (finished) this.clear();
    return { bubble: { kind: 'none' }, mouth: 0, finished };
  }
}
