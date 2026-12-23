/** A long piece of work that stops every few milliseconds so that a picture can be drawn in between. */
export type Steps<T> = Generator<void, T, void>;

/** Does all of it at once. */
export function finish<T>(work: Steps<T>): T {
  for (;;) {
    const r = work.next();
    if (r.done) return r.value;
  }
}

/** One long job at a time, done a little in every picture. A newer order waits until the running one is done, so that something new is seen even while orders keep coming. */
export class Job {
  private work: Steps<void> | null = null;
  private next: (() => Steps<void>) | null = null;
  /** What the last finished job took in all (ms). */
  took = 0;
  private spent = 0;

  get busy(): boolean {
    return !!this.work || !!this.next;
  }
  order(make: () => Steps<void>): void {
    this.next = make;
  }
  /** Forgets everything: what the job was for is out of date. */
  drop(): void {
    this.work = this.next = null;
    this.spent = 0;
  }
  /** Works for about `ms`; true when a job was finished in it. */
  step(ms: number, clock: () => number = () => performance.now()): boolean {
    const from = clock();
    let done = false;
    let now = from;
    while (this.busy && (now - from < ms || now === from)) {
      if (!this.work) {
        this.work = this.next!();
        this.next = null;
        this.spent = 0;
      }
      const r = this.work.next();
      const t = clock();
      this.spent += t - now;
      if (t === now && ms <= 0) break;
      now = t;
      if (r.done) {
        this.work = null;
        this.took = this.spent;
        done = true;
        if (Number.isFinite(ms)) break;
      }
    }
    return done;
  }
}
