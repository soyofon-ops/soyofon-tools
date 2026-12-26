/** Longer without a press is a stop: the boss is gone, or the player is. */
export const REST = 5;

/** What the watching window tells: sent when something changed. Times are seconds counted from the moment of sending. */
export interface Beat {
  state: 'searching' | 'spinning' | 'ready';
  visible: boolean;
  clear: boolean;
  /** How long the GCD could have been pressed by now, or null while it cannot. */
  idle: number | null;
  /** Seconds until the running cooldown is over. */
  endsIn: number | null;
  /** The GCD was pressed: how long ago, and how long it had been possible before. */
  pressed?: { ago: number; late: number };
  lastGcd: number | null;
}

export type Phase = 'off' | 'searching' | 'covered' | 'spinning' | 'busy' | 'wait' | 'late' | 'rest';
export interface Stats { count: number; slow: number; lost: number }
export interface MonitorView {
  phase: Phase;
  /** Seconds the GCD has been ready, at the moment of sending. */
  late: number;
  endsIn: number | null;
  lastGcd: number | null;
  /** The last press, if it was late. A new number for each. */
  tag: { id: number; late: number } | null;
  stats: Stats;
}

/** Decides when a GCD is late. Times are milliseconds on one steady clock. */
export class Judge {
  tolerance: number;
  stats: Stats = { count: 0, slow: 0, lost: 0 };
  private beat: Beat | null = null;
  private idleFrom: number | null = null;
  private endsAt: number | null = null;
  private away = false;
  private stateFrom = 0;
  private tag: MonitorView['tag'] = null;
  constructor(tolerance: number) { this.tolerance = tolerance; }

  /** Takes news from the watcher. Returns when the GCD was pressed, if it was. */
  hear(b: Beat, now: number): number | null {
    if (b.state !== this.beat?.state) this.stateFrom = now;
    this.beat = b;
    this.endsAt = b.endsIn === null ? null : now + b.endsIn * 1000;
    let pressed: number | null = null;
    if (b.pressed) {
      pressed = now - b.pressed.ago * 1000;
      // the time the boss was out of reach is not the player's
      const late = this.away ? 0 : this.idleFrom === null ? b.pressed.late : Math.min(b.pressed.late, Math.max(0, (pressed - this.idleFrom) / 1000));
      this.stats.count++;
      this.tag = null;
      if (late > this.tolerance && late <= REST) {
        this.stats.slow++;
        this.stats.lost += late;
        this.tag = { id: this.stats.count, late };
      }
    }
    if (b.idle === null) this.idleFrom = null;
    // the boss may have come back after the GCD was ready, so an earlier beginning is not taken again
    else this.idleFrom ??= now - b.idle * 1000;
    return pressed;
  }

  /** The plan says the boss is out of reach now. */
  setAway(away: boolean, now: number): void {
    if (away === this.away) return;
    this.away = away;
    if (!away && this.idleFrom !== null) this.idleFrom = now;
  }

  reset(): void { this.stats = { count: 0, slow: 0, lost: 0 }; this.tag = null; }
  /** Nothing is watched any more. */
  forget(): void { this.beat = null; this.idleFrom = null; this.endsAt = null; this.tag = null; }

  view(now: number): MonitorView {
    const b = this.beat;
    const late = this.idleFrom === null ? 0 : (now - this.idleFrom) / 1000;
    const phase: Phase = !b ? 'searching' : !b.visible ? 'covered' : b.state === 'searching' ? 'searching' : b.state === 'spinning' ? 'spinning'
      : this.away ? 'rest' : this.idleFrom === null ? (now - this.stateFrom > 400 ? 'busy' : 'wait') : late > REST ? 'rest' : late > this.tolerance && b.clear ? 'late' : 'wait';
    return { phase, late, endsIn: this.endsAt === null ? null : (this.endsAt - now) / 1000, lastGcd: b?.lastGcd ?? null, tag: this.tag, stats: { ...this.stats } };
  }
}
