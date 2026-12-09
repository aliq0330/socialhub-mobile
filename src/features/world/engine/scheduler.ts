/** Timer port, so the engine can run on fake time in tests and be paused when the app is in the background. */
export interface Scheduler {
  after(ms: number, fn: () => void): () => void;
  every(ms: number, fn: () => void): () => void;
}

export const systemScheduler: Scheduler = {
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
  every(ms, fn) {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
};

/** Manual clock for tests: `advance(ms)` runs due timers in order. */
export class FakeClock implements Scheduler {
  now = 0;
  private seq = 0;
  private timers: Array<{ id: number; at: number; every: number | null; fn: () => void }> = [];

  after(ms: number, fn: () => void): () => void {
    const id = (this.seq += 1);
    this.timers.push({ id, at: this.now + ms, every: null, fn });
    return () => {
      this.timers = this.timers.filter((t) => t.id !== id);
    };
  }

  every(ms: number, fn: () => void): () => void {
    const id = (this.seq += 1);
    this.timers.push({ id, at: this.now + ms, every: ms, fn });
    return () => {
      this.timers = this.timers.filter((t) => t.id !== id);
    };
  }

  advance(ms: number): void {
    const target = this.now + ms;
    for (;;) {
      const due = this.timers.filter((t) => t.at <= target).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      this.now = due.at;
      if (due.every !== null) due.at += due.every;
      else this.timers = this.timers.filter((t) => t.id !== due.id);
      due.fn();
    }
    this.now = target;
  }

  get pending(): number {
    return this.timers.length;
  }
}
