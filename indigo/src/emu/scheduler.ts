// Cycle-based event scheduler ("core timing").
// The CPU counts cycles in state.t and counts down state.down to the next event;
// when it reaches zero the system runs every event that is due.

export interface TimeSource { t: number; down: number; }

export class SchedEvent {
  time = 0;
  live = false;
  constructor(public name: string, public fn: (late: number) => void) { }
}

export class Scheduler {
  private q: SchedEvent[] = [];
  /** Maximum number of cycles the CPU may run before coming back to check. */
  maxSlice = 20000;

  constructor(public ts: TimeSource) { }

  get now(): number { return this.ts.t; }

  private registry = new Map<string, SchedEvent>();

  /** Create a reusable event object. */
  event(name: string, fn: (late: number) => void): SchedEvent {
    const ev = new SchedEvent(name, fn);
    this.registry.set(name, ev);
    return ev;
  }

  /** Pending events as (name, cycles from now), for save states. */
  save(): [string, number][] {
    return this.q.filter(e => this.registry.get(e.name) === e).map(e => [e.name, e.time - this.ts.t]);
  }

  restore(list: [string, number][]): void {
    this.clear();
    for (const [name, delta] of list) {
      const ev = this.registry.get(name);
      if (ev) this.schedule(ev, delta);
    }
    this.updateDown();
  }

  /** Schedule (or reschedule) an event `delay` cycles from now. */
  schedule(ev: SchedEvent, delay: number): void {
    if (ev.live) this.remove(ev);
    ev.time = this.ts.t + (delay > 0 ? delay : 0);
    ev.live = true;
    const q = this.q;
    let i = q.length;
    while (i > 0 && q[i - 1].time > ev.time) i--;
    q.splice(i, 0, ev);
    const d = ev.time - this.ts.t;
    if (d < this.ts.down) this.ts.down = d;
  }

  /** Schedule at an absolute cycle time. */
  scheduleAt(ev: SchedEvent, time: number): void {
    this.schedule(ev, time - this.ts.t);
  }

  isLive(ev: SchedEvent): boolean { return ev.live; }

  remove(ev: SchedEvent): void {
    if (!ev.live) return;
    const i = this.q.indexOf(ev);
    if (i >= 0) this.q.splice(i, 1);
    ev.live = false;
  }

  /** Run all events whose time has come and set ts.down to the next deadline. */
  runDue(): void {
    const q = this.q, ts = this.ts;
    while (q.length && q[0].time <= ts.t) {
      const ev = q.shift()!;
      ev.live = false;
      ev.fn(ts.t - ev.time);
    }
    this.updateDown();
  }

  updateDown(): void {
    const q = this.q, ts = this.ts;
    let d = q.length ? q[0].time - ts.t : this.maxSlice;
    if (d > this.maxSlice) d = this.maxSlice;
    ts.down = d;
  }

  /** Cycles until the next event (used for idle skipping). */
  untilNext(): number {
    return this.q.length ? Math.max(0, this.q[0].time - this.ts.t) : this.maxSlice;
  }

  /** Serialize event timings (for save states). */
  snapshot(): { name: string; time: number }[] {
    return this.q.map(e => ({ name: e.name, time: e.time }));
  }

  clear(): void {
    for (const e of this.q) e.live = false;
    this.q.length = 0;
  }
}
