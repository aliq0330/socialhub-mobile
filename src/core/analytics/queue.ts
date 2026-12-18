/**
 * A bounded queue that hands events out in batches. Used for analytics and for error reports.
 * Pure: no imports. The caller decides when to flush (`due`) and puts a failed batch back at the front (`restore`).
 */
export interface BatchQueueOptions {
  /** Most items kept; the oldest are dropped first when full (a phone offline for a day must not grow without bound). */
  max: number;
  /** Items per batch. */
  batch: number;
  /** Flush when this many are waiting... */
  flushAt: number;
  /** ...or when the oldest has waited this long (ms). */
  flushAfterMs: number;
}

export function createBatchQueue<T>(options: BatchQueueOptions) {
  let items: T[] = [];
  let oldestAt: number | null = null;
  let dropped = 0;
  return {
    push(item: T, now: number): void {
      items.push(item);
      if (oldestAt === null) oldestAt = now;
      if (items.length > options.max) {
        dropped += items.length - options.max;
        items = items.slice(items.length - options.max);
      }
    },
    /** True when a flush is due at `now`. */
    due(now: number): boolean {
      if (items.length === 0) return false;
      return items.length >= options.flushAt || (oldestAt !== null && now - oldestAt >= options.flushAfterMs);
    },
    /** Removes and returns the next batch (oldest first). */
    take(now: number): T[] {
      const out = items.slice(0, options.batch);
      items = items.slice(out.length);
      oldestAt = items.length ? now : null;
      return out;
    },
    /** Puts a batch that could not be sent back in front, respecting `max`. */
    restore(batch: T[], now: number): void {
      items = [...batch, ...items];
      if (items.length > options.max) {
        dropped += items.length - options.max;
        items = items.slice(items.length - options.max);
      }
      if (items.length && oldestAt === null) oldestAt = now;
    },
    clear(): void {
      items = [];
      oldestAt = null;
    },
    size(): number {
      return items.length;
    },
    dropped(): number {
      return dropped;
    },
  };
}

export type BatchQueue<T> = ReturnType<typeof createBatchQueue<T>>;
