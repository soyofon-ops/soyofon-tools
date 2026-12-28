import { screen, type BrowserWindow } from 'electron';
import { CH } from '../../shared/channels';
import { fleetPlace, type FleetPlace, type Ufo } from '../../shared/fleet';
import type { Rect } from '../../shared/types';

export interface FleetView extends Omit<FleetPlace, 'window'> { ufos: Ufo[]; opacity: number }

interface Needs {
  create: (at: Rect) => BrowserWindow;
  /** Where she stands on the screen, or null while she is not there. */
  frame: () => Rect | null;
  shown: () => number;
  /** Those in the air, or none when they are not wanted. */
  ufos: () => Ufo[];
  bubble: () => boolean;
  buttons: () => 'none' | 'above' | 'over';
  pinned: () => boolean;
  opacity: () => number;
}

/** The saucers over her: a window of its own, there only while somebody is at work. The mouse always goes through it. */
export class FleetWindow {
  win: BrowserWindow | null = null;
  private place: FleetPlace | null = null;
  private sent = '';
  private readonly needs: Needs;

  constructor(needs: Needs) { this.needs = needs; }

  view(): FleetView | null {
    if (!this.place) return null;
    const { window: _, ...place } = this.place;
    return { ...place, ufos: this.needs.ufos(), opacity: this.needs.opacity() };
  }

  /** Brings the window in line with who is at work and where she stands. */
  update(): void {
    const frame = this.needs.ufos().length ? this.needs.frame() : null;
    if (!frame) { this.close(); return; }
    const before = this.place?.window;
    this.place = fleetPlace(frame, screen.getDisplayMatching(frame).workArea, { shown: this.needs.shown(), bubble: this.needs.bubble(), buttons: this.needs.buttons() });
    const at = this.place.window;
    if (!this.win) {
      const w = this.needs.create(at);
      this.win = w;
      this.sent = '';
      w.setIgnoreMouseEvents(true);
      w.once('ready-to-show', () => { if (this.win !== w || w.isDestroyed()) return; w.setAlwaysOnTop(this.needs.pinned(), 'screen-saver'); w.showInactive(); });
      w.on('closed', () => { if (this.win === w) this.win = null; });
      w.webContents.on('render-process-gone', () => { if (!w.isDestroyed()) w.destroy(); });
      return;
    }
    if (!before || before.x !== at.x || before.y !== at.y || before.width !== at.width || before.height !== at.height) this.win.setBounds(at);
    const view = this.view();
    const key = JSON.stringify([view, this.needs.pinned()]);
    if (key === this.sent) return;
    this.sent = key;
    this.win.setAlwaysOnTop(this.needs.pinned(), 'screen-saver');
    this.win.webContents.send(CH.fleet, view);
  }

  private close(): void {
    const w = this.win;
    this.win = null;
    this.place = null;
    if (w && !w.isDestroyed()) w.destroy();
  }

  raise(): void { if (this.win?.isVisible() && this.needs.pinned()) this.win.moveTop(); }
}
