import { screen, type BrowserWindow } from 'electron';
import { BUBBLE_WIDTH, bubblePlace, type BubblePlace } from '../../shared/bubble-layout';
import { CH } from '../../shared/channels';
import { inside } from '../../shared/geometry';
import type { News } from '../../shared/schedule';
import type { Ask, Bot } from '../../shared/secretary';
import type { Bubble } from '../../shared/speaker';
import type { BubbleStyle, Rect } from '../../shared/types';

export interface BubbleView { bubble: Bubble; ask: Ask | null; /** Something done by the clock. It waits until she is quiet. */ news: News | null; side: BubblePlace['side']; tip: number; height: number; name: string; style: BubbleStyle; opacity: number; /** Only questions can be clicked. */ locked: boolean; /** The field to type in is open. */ input: boolean; /** What she says to that. */ greet: string; /** Goes up each time the keyboard is wanted there. */ focus: number; busy: boolean; /** Helpers that can be chosen with @. */ bots: Bot[] }

interface Needs {
  create: (at: Rect) => BrowserWindow;
  /** Where she stands on the screen, or null while she is not there. */
  frame: () => Rect | null;
  shown: () => number;
  words: () => boolean;
  pinned: () => boolean;
  ask: () => Ask | null;
  news: () => News | null;
  looks: () => Pick<BubbleView, 'name' | 'style' | 'opacity' | 'locked' | 'busy' | 'bots'>;
  greet: () => string;
  typing: (on: boolean) => void;
  /** It came up or went away. */
  turned: () => void;
  /** The pointer rests on the words, so they stay. */
  hold: (on: boolean) => void;
}

/** The bubble beside her: a window of its own, because it is wider than she is and changes sides. */
export class BubbleWindow {
  win: BrowserWindow | null = null;
  private bubble: Bubble = { kind: 'none' };
  private areas: Rect[] = [];
  private place: BubblePlace | null = null;
  /** It is on the screen. */
  open = false;
  private typing = false;
  private input = false;
  private greet = '';
  private focus = 0;
  private pointer: NodeJS.Timeout | null = null;
  private readonly needs: Needs;

  constructor(needs: Needs) { this.needs = needs; }

  /** A reminder does not wait until she is done talking, only until an answer that is being typed is sent. */
  private get urgent(): News | null { const n = this.needs.news(); return n?.remind && !(this.bubble.kind === 'ask' && this.typing) ? n : null; }
  /** The reminder that stands there now. */
  get ringing(): string | null { return this.open ? this.urgent?.id ?? null : null; }

  view(): BubbleView | null {
    const p = this.place;
    const urgent = this.urgent;
    return p && { bubble: urgent ? { kind: 'none' } : this.bubble, ask: this.needs.ask(), news: urgent ?? (this.bubble.kind === 'none' ? this.needs.news() : null), side: p.side, tip: p.tip, height: p.height, input: this.input, greet: this.greet, focus: this.focus, ...this.needs.looks() };
  }

  show(b: Bubble): void { this.bubble = b; this.update(); }

  /** Opens the field to type in, or brings the keyboard back to it. */
  speak(): void { if (!this.input) this.greet = this.needs.greet(); this.input = true; this.focus++; this.update(); }
  /** It is open and has the keyboard. */
  get listening(): boolean { return this.input && this.typing; }
  close(): void { if (!this.input) return; this.input = false; this.type(false); this.update(); }
  get placed(): boolean { return !!this.needs.frame(); }

  /** Brings the window in line with what there is to show. */
  update(): void {
    const frame = this.needs.frame();
    if (!frame) this.input = false;
    // between what was just sent and her first thought there is nothing to show for a moment: going away for that would flicker
    const between = this.bubble.kind === 'none' && this.needs.words() && this.needs.looks().busy;
    const wanted = !!frame && (this.input || !!this.urgent || between || (this.bubble.kind === 'none' && !!this.needs.news()) || (this.bubble.kind === 'ask' ? !!this.needs.ask() : this.bubble.kind !== 'none' && this.needs.words()));
    if (!wanted) { this.hide(); return; }
    this.follow();
    const at = this.place!;
    if (!this.win) {
      const w = this.needs.create({ x: at.x, y: at.y, width: BUBBLE_WIDTH, height: at.height });
      this.win = w;
      this.passing = true;
      w.setIgnoreMouseEvents(true);
      w.once('ready-to-show', () => { if (this.open && !w.isDestroyed()) this.reveal(); });
      // the keyboard can come right back while the window opens
      w.on('blur', () => setTimeout(() => { if (this.win === w && !w.isDestroyed() && !w.isFocused()) this.type(false); }, 150));
      w.on('closed', () => { if (this.win === w) this.win = null; });
      w.webContents.on('render-process-gone', () => { if (!w.isDestroyed()) w.destroy(); });
      this.open = true;
      this.needs.turned();
      return;
    }
    this.win.webContents.send(CH.bubble, this.view());
    if (!this.open) { this.open = true; this.reveal(); this.needs.turned(); }
    this.win.setAlwaysOnTop(this.needs.pinned(), 'screen-saver');
  }

  private reveal(): void {
    if (!this.win) return;
    this.win.setAlwaysOnTop(this.needs.pinned(), 'screen-saver');
    this.win.showInactive();
    if (this.typing) this.take();
    this.pointer ??= setInterval(() => this.watch(), 50);
  }

  private hide(): void {
    if (!this.open) return;
    this.open = false;
    this.type(false);
    this.needs.hold(false);
    if (this.pointer) clearInterval(this.pointer);
    this.pointer = null;
    this.areas = [];
    this.win?.webContents.send(CH.bubble, null);
    this.win?.hide();
    this.needs.turned();
  }

  /** Keeps beside her while she is moved. */
  follow(): void {
    const f = this.needs.frame();
    if (!f) return;
    const before = this.place;
    const p = this.place = bubblePlace(f, screen.getDisplayMatching(f).workArea, this.needs.shown());
    if (!this.win || !before || (before.x === p.x && before.y === p.y && before.height === p.height && before.side === p.side && before.tip === p.tip)) return;
    this.win.setBounds({ x: p.x, y: p.y, width: BUBBLE_WIDTH, height: p.height });
    if (this.open && (before.side !== p.side || before.tip !== p.tip || before.height !== p.height)) this.win.webContents.send(CH.bubble, this.view());
  }

  raise(): void { if (this.open && this.needs.pinned() && !this.typing) this.win?.moveTop(); }

  setAreas(areas: Rect[]): void { this.areas = areas; }

  private passing = true;
  /** Everything but the bubble itself lets the mouse through to what is below. */
  private watch(): void {
    if (!this.win || !this.place) return;
    const p = screen.getCursorScreenPoint();
    const at = { x: p.x - this.place.x, y: p.y - this.place.y };
    const pass = !this.areas.some((a) => inside(at, a));
    if (pass === this.passing) return;
    this.passing = pass;
    this.win.setIgnoreMouseEvents(pass);
    if (pass) this.needs.hold(false);
  }

  /** The page may believe the pointer is still there long after the mouse goes through it. */
  hold(on: boolean): void { this.needs.hold(on && !this.passing); }

  /** It takes the keyboard only while an answer is being typed into it. */
  type(on: boolean): void {
    if (!this.win || (!on && !this.typing)) return;
    if (on !== this.typing) {
      this.typing = on;
      this.needs.typing(on);
      this.win.setFocusable(on);
      this.win.setSkipTaskbar(true);
    }
    if (on) this.take(); else if (this.win.isFocused()) {
      this.win.blur();
      // on a Mac that puts it behind everything else
      if (process.platform === 'darwin' && this.open) { this.win.showInactive(); this.win.moveTop(); }
    }
  }

  private taking: NodeJS.Timeout | null = null;
  /** Asks for the keyboard until it has it: the first time can be too early for a window that is just coming up. */
  private take(tries = 6): void {
    if (this.taking) clearTimeout(this.taking);
    this.taking = null;
    if (!this.win || this.win.isDestroyed() || !this.typing || this.win.isFocused()) return;
    if (this.win.isVisible()) this.win.focus();
    if (tries > 1) this.taking = setTimeout(() => this.take(tries - 1), 70);
  }
}
