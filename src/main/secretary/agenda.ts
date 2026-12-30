import { randomUUID } from 'node:crypto';
import { foldersOf, type Bot } from '../../shared/secretary';
import { dueSince, LATE, plannedTask, tidyRuns, type Plan, type Run } from '../../shared/schedule';

interface Needs {
  plans: () => Plan[];
  /** Changes one plan and keeps it. */
  mark: (id: string, patch: Partial<Plan>) => void;
  bot: (id: string) => Bot | undefined;
  /** Does the work. It reports through `put` and says itself how it ended. */
  work: (run: Run, bot: Bot, prompt: string, signal: AbortSignal, put: (p: Partial<Run>) => void) => Promise<void>;
  /** Something changed that can be seen. `now` when it is more than progress. */
  changed: (now: boolean) => void;
  /** It ended, and she should say so. */
  told: (run: Run) => void;
  /** Work is under way, so the computer should not go to sleep over it. */
  awake: (on: boolean) => void;
}
type Origin = Pick<Plan, 'id' | 'bot' | 'task'>;

/** Does what is planned when its time has come, and keeps what came of it. */
export class Agenda {
  runs: Run[];
  private readonly live = new Map<string, { plan: string; stop: AbortController }>();
  private readonly needs: Needs;
  private quiet: number;

  constructor(runs: Run[], needs: Needs, quiet: number) { this.runs = runs; this.needs = needs; this.quiet = quiet; }

  /** The network takes a moment after waking up. */
  woke(until: number): void { this.quiet = until; }

  tick(now = Date.now()): void {
    if (now < this.quiet) return;
    for (const p of this.needs.plans()) {
      // the clock was set back a good deal: count from here
      if (p.since > now + 3_600_000) { this.needs.mark(p.id, { since: now }); continue; }
      if (!p.on || p.draft || !p.task.trim() || [...this.live.values()].some((l) => l.plan === p.id)) continue;
      const due = dueSince(p.when, p.since, now);
      if (due === null) continue;
      this.needs.mark(p.id, { since: due, ...(p.when.repeat === 'once' ? { on: false } : {}) });
      if (now - due > LATE && !p.catchUp) this.add({ ...this.blank(p, due, now), state: 'missed', end: now, seen: true });
      else void this.start(p, due, p.tell, now);
    }
  }

  /** She was put away for a while: what came up in that time is let go, not made up for. */
  skip(now = Date.now()): void {
    for (const p of this.needs.plans()) {
      if (!p.on || p.draft || dueSince(p.when, p.since, now) === null) continue;
      this.needs.mark(p.id, { since: now, ...(p.when.repeat === 'once' ? { on: false } : {}) });
    }
  }

  private blank(p: Origin, due: number | null, now: number): Run {
    const bot = this.needs.bot(p.bot);
    return { id: randomUUID(), plan: p.id, bot: p.bot, name: bot?.name.trim() || '子機器人', task: p.task, state: 'waiting', doing: '', report: '', folder: (bot && foldersOf(bot).join('、')) || null, changed: [], due, at: now, end: null, say: '', why: '', seen: false };
  }
  private add(run: Run): void { this.runs = tidyRuns([run, ...this.runs], run.at); this.needs.changed(true); }

  /** By hand there is no `due`, and she always says when it is done. */
  async start(p: Origin, due: number | null, tell: boolean, now = Date.now()): Promise<void> {
    if ([...this.live.values()].some((l) => l.plan === p.id)) return;
    const bot = this.needs.bot(p.bot);
    const last = this.runs.find((r) => r.plan === p.id && r.state === 'done' && r.report);
    let run = this.blank(p, due, now);
    const stop = new AbortController();
    const put = (patch: Partial<Run>) => {
      const turned = patch.state !== undefined && patch.state !== run.state;
      run = { ...run, ...patch };
      this.runs = this.runs.map((r) => (r.id === run.id ? run : r));
      this.needs.changed(turned);
    };
    this.live.set(run.id, { plan: p.id, stop });
    if (this.live.size === 1) this.needs.awake(true);
    this.add(run);
    try {
      if (!bot) put({ state: 'failed', why: '子機器人刪掉了', report: '負責的子機器人已經刪掉了。到「設定 → 排程」選另一個。' });
      else if (!bot.on) put({ state: 'failed', why: `${run.name}休息中`, report: `${run.name}關掉了，所以沒有做。到「設定 → 子機器人」打開，或把排程交給別的子機器人。` });
      else await this.needs.work(run, bot, plannedTask(p.task, last ? { at: last.at, report: last.report } : null), stop.signal, put);
    } catch (e) { console.error(e); put({ state: 'failed', why: '沒有正常完成', report: '出了意料之外的問題，再試一次。' }); }
    this.live.delete(run.id);
    if (!this.live.size) this.needs.awake(false);
    const stopped = run.state === 'stopped';
    put({ end: Date.now(), doing: '', ...(stopped ? { seen: true } : {}) });
    this.needs.changed(true);
    if (!stopped && (tell || run.state === 'failed')) this.needs.told(run);
  }

  again(id: string): void {
    const r = this.runs.find((x) => x.id === id);
    if (!r) return;
    const p = this.needs.plans().find((x) => x.id === r.plan);
    void this.start(p?.task.trim() ? p : { id: r.plan, bot: r.bot, task: r.task }, null, true);
  }
  stop(id: string): void { this.live.get(id)?.stop.abort(); }
  stopAll(): void { for (const l of this.live.values()) l.stop.abort(); }
  see(id: string): void { if (this.runs.some((r) => r.id === id && !r.seen)) { this.runs = this.runs.map((r) => (r.id === id ? { ...r, seen: true } : r)); this.needs.changed(true); } }
  get unseen(): number { return this.runs.filter((r) => !r.seen && r.end !== null).length; }
}
