import { within } from './claude';

interface Errand { folder: string | null; writes: boolean; signal: AbortSignal; go: () => Promise<void>; dropped: () => void; done: () => void }

/**
 * Lets the helpers work a few at a time, whoever sent them. Two that change files in the same place would write over
 * each other, so those go one after the other.
 */
export class Crew {
  private readonly queue: Errand[] = [];
  private readonly busy = new Set<Errand>();
  private readonly atOnce: number;
  constructor(atOnce: number) { this.atOnce = atOnce; }

  /** Comes back when it is done, or when it was called off before its turn came. */
  send(e: Omit<Errand, 'done'>): Promise<void> {
    return new Promise((done) => {
      const errand = { ...e, done };
      const off = () => { const i = this.queue.indexOf(errand); if (i < 0) return; this.queue.splice(i, 1); e.dropped(); done(); };
      if (e.signal.aborted) { e.dropped(); done(); return; }
      e.signal.addEventListener('abort', off, { once: true });
      this.queue.push(errand);
      this.next();
    });
  }

  private free(e: Errand): boolean {
    return !e.folder || !e.writes || ![...this.busy].some((b) => b.folder && b.writes && (within(b.folder, e.folder!) || within(e.folder!, b.folder)));
  }

  private next(): void {
    while (this.busy.size < this.atOnce) {
      const i = this.queue.findIndex((e) => this.free(e));
      if (i < 0) return;
      const e = this.queue.splice(i, 1)[0]!;
      this.busy.add(e);
      void e.go().catch((x: unknown) => console.error(x)).finally(() => { this.busy.delete(e); e.done(); this.next(); });
    }
  }
}
