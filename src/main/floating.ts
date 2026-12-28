import { screen, type BrowserWindow } from 'electron';
import { CH } from '../shared/channels';
import { TOOLBAR } from '../shared/clock-layout';
import { inside, keepReachable, keepWhole, SHAKE } from '../shared/geometry';
import type { Rect } from '../shared/types';

export interface Place { x: number; y: number; width: number }

interface Kind {
  create: (size: { width: number; height: number }, place: Place) => BrowserWindow;
  /** Window and hover frame for a content width. */
  layout: (width: number) => { frame: Rect; window: { width: number; height: number } };
  pulled: (start: number, dx: number, dy: number) => number;
  shown: () => boolean;
  /** The mouse goes through it. */
  locked: () => boolean;
  /** It can be used, but not moved or resized. */
  fixed?: () => boolean;
  pinned: () => boolean;
  /** Resize by changing only the content while pulling, and the window at the end. */
  stretch: () => boolean;
  /** Too small to be left half outside or to have its buttons laid over it: all of it stays on the screen, and the room above too. */
  small?: () => boolean;
  /** The place changed for good. */
  settled: () => void;
  /** Close the window while it is not shown, instead of hiding it. */
  brief?: boolean;
  /** False while its tool is not used at all: then there is no window, not even a hidden one. */
  used?: () => boolean;
  /** It stands somewhere else or has another size. */
  moved?: () => void;
  /** The pointer came to rest on it, or left. */
  hovered?: () => void;
}

export const workAreas = (): Rect[] => {
  const main = screen.getPrimaryDisplay();
  return [main, ...screen.getAllDisplays().filter((d) => d.id !== main.id)].map((d) => d.workArea);
};

/** A see-through window on top of everything that never takes the keyboard: moved, resized and locked the same way everywhere. */
export class Floating {
  win: BrowserWindow | null = null;
  place: Place;
  private readonly kind: Kind;
  private pointer: NodeJS.Timeout | null = null;
  private hovering = false;
  private drag: { stretch: boolean; timer: NodeJS.Timeout } | null = null;

  constructor(kind: Kind, place: Place) { this.kind = kind; this.place = place; }

  /** Where its buttons are out: above it, or laid over it where there is no room. */
  get buttons(): 'none' | 'above' | 'over' { return !this.hovering || !this.win ? 'none' : this.low ? 'over' : 'above'; }
  private low = false;

  get dragging(): boolean { return !!this.drag; }

  private open(): void {
    const w = this.kind.create(this.kind.layout(this.place.width).window, this.place);
    this.win = w;
    this.hovering = false;
    w.setIgnoreMouseEvents(true);
    w.once('ready-to-show', () => this.apply());
    w.on('closed', () => { if (this.win === w) this.win = null; });
    // rebuild it if its page dies, so an all-day window does not stay blank
    w.webContents.on('render-process-gone', () => { if (!w.isDestroyed()) w.destroy(); setTimeout(() => this.apply(), 1000); });
  }

  put(): void {
    this.win?.setBounds({ x: this.place.x, y: this.place.y, ...this.kind.layout(this.place.width).window });
    this.kind.moved?.();
  }

  /** Put it back in sight when its screen is gone, then remember where it is. */
  settle(): void {
    const { frame, window } = this.kind.layout(this.place.width);
    const at = { x: this.place.x, y: this.place.y, ...window };
    const { x, y } = this.kind.small?.() ? keepWhole(at, frame, screen.getDisplayMatching(at).workArea) : keepReachable(at, workAreas(), TOOLBAR + 40);
    this.place = { ...this.place, x, y };
    this.put();
    this.kind.settled();
  }

  /** Bring the window in line with the settings. */
  apply(): void {
    const shown = this.kind.shown();
    const brief = this.kind.brief || this.kind.used?.() === false;
    if (!this.win) { if (shown || !brief) this.open(); return; }
    this.win.setAlwaysOnTop(this.kind.pinned(), 'screen-saver');
    if (shown && !this.win.isVisible()) this.win.showInactive();
    if (!shown && brief) { this.endDrag(); const w = this.win; this.win = null; w.destroy(); }
    else if (!shown && this.win.isVisible()) this.win.hide();
    this.watchPointer();
  }

  /*
   * Mouse clicks pass through until the pointer rests on the window. Looking at the pointer's position
   * a few times a second does that without hooking the system's mouse input.
   */
  private setHover(on: boolean): void {
    if (on === this.hovering || !this.win) return;
    this.hovering = on;
    this.win.setIgnoreMouseEvents(!on);
    const top = screen.getDisplayMatching(this.win.getBounds()).workArea.y;
    this.low = this.place.y < top;
    this.win.webContents.send(CH.hover, { on, low: this.low });
    this.kind.hovered?.();
  }

  private watchPointer(): void {
    const needed = !!this.win && this.kind.shown() && !this.kind.locked();
    if (needed && !this.pointer) {
      this.pointer = setInterval(() => {
        if (!this.win || this.drag) return;
        const l = this.kind.layout(this.place.width);
        const { x, y } = this.place;
        const area: Rect = this.hovering ? { x, y, ...l.window } : { ...l.frame, x: x + l.frame.x, y: y + l.frame.y };
        this.setHover(inside(screen.getCursorScreenPoint(), area));
      }, 33);
    } else if (!needed) {
      if (this.pointer) clearInterval(this.pointer);
      this.pointer = null;
      this.setHover(false);
    }
  }

  /** Some full-screen style games put themselves in front again, so claim the top regularly. */
  raise(): void {
    if (this.win?.isVisible() && this.kind.pinned() && !this.drag) this.win.moveTop();
  }

  /** The main process follows the pointer while dragging, because the window moves away under the page. */
  startDrag(kind: 'move' | 'resize'): void {
    if (!this.win || this.drag || this.kind.locked() || this.kind.fixed?.()) return;
    const start = { ...this.place };
    const from = screen.getCursorScreenPoint();
    const stretch = kind === 'resize' && this.kind.stretch();
    if (stretch) {
      // hold the content still, open the window up to the screen edge once, then only the content changes size
      this.win.webContents.send(CH.width, start.width);
      const size = this.kind.layout(start.width).window;
      const a = screen.getDisplayMatching({ x: start.x, y: start.y, ...size }).bounds;
      this.win.setBounds({ x: start.x, y: start.y, width: Math.max(size.width, a.x + a.width - start.x), height: Math.max(size.height, a.y + a.height - start.y) });
    }
    let off = false;
    const step = () => {
      const p = screen.getCursorScreenPoint();
      const dx = p.x - from.x;
      const dy = p.y - from.y;
      // a hand that shakes a little while clicking does not move anything
      if (!off && kind === 'move' && Math.hypot(dx, dy) <= SHAKE) return;
      off = true;
      const next = kind === 'move' ? { ...start, x: start.x + dx, y: start.y + dy } : { ...start, width: this.kind.pulled(start.width, dx, dy) };
      if (next.x === this.place.x && next.y === this.place.y && next.width === this.place.width) return;
      this.place = next;
      if (stretch) this.win?.webContents.send(CH.width, next.width);
      else this.put();
    };
    this.drag = { stretch, timer: setInterval(step, 8) };
  }

  endDrag(): void {
    if (!this.drag) return;
    clearInterval(this.drag.timer);
    const { stretch } = this.drag;
    this.drag = null;
    this.settle();
    if (stretch) this.win?.webContents.send(CH.width, null);
  }
}
