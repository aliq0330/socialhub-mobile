/** How a file is fetched from the internet: a few at a time, tried again when the line is bad, never the same one twice at once. Pure. */

export interface Patience {
  /** The waits between the tries, in milliseconds: one more try than there are waits. */
  waits: readonly number[];
  /** A try that takes longer is given up. */
  timeoutMs: number;
}

export const PATIENCE: Patience = { waits: [600, 2500], timeoutMs: 25_000 };

/** Runs `job` until it works or the tries are used up; every try gets a signal that ends it when it takes too long. */
export async function withPatience<T>(job: (signal: AbortSignal) => Promise<T>, { waits, timeoutMs }: Patience = PATIENCE): Promise<T> {
  for (let n = 0; ; n += 1) {
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // the race: a job that does not listen to the signal is left behind all the same
      return await Promise.race([
        job(stop.signal),
        new Promise<never>((_, no) => {
          timer = setTimeout(() => {
            stop.abort();
            no(new Error('timeout'));
          }, timeoutMs);
        }),
      ]);
    } catch (e) {
      const wait = waits[n];
      if (wait === undefined) throw e;
      await new Promise((go) => setTimeout(go, wait));
    } finally {
      clearTimeout(timer);
    }
  }
}

/** At most `places` jobs run at once; the others wait in line. */
export function createLine(places: number): <T>(job: () => Promise<T>) => Promise<T> {
  let free = places;
  const waiting: (() => void)[] = [];
  return async (job) => {
    if (free > 0) free -= 1;
    else await new Promise<void>((go) => waiting.push(go));
    try {
      return await job();
    } finally {
      const next = waiting.shift();
      if (next) next(); // its place goes straight to the next one
      else free += 1;
    }
  };
}

/** One job per key at a time: whoever asks meanwhile gets the same answer. */
export function createShared<T>(): (key: string, job: () => Promise<T>) => Promise<T> {
  const running = new Map<string, Promise<T>>();
  return (key, job) => {
    let p = running.get(key);
    if (!p) {
      p = job().finally(() => running.delete(key));
      running.set(key, p);
    }
    return p;
  };
}
