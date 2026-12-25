/**
 * The backup of many matches in few written rows (docs/TABLE-SERVER.md): Cloudflare counts rows, not their size. Every time something changed, ONE row
 * is written with all matches that changed; the rows are used in a circle. A match that has been quiet for a whole round is written again with the
 * row that is about to be overwritten, so nothing is ever deleted and the newest state of every match is always in one of the rows.
 */
export interface RingRow<T> {
  n: number;
  /** null: the match is over. */
  m: Record<string, T | null>;
}

export class Ring<T> {
  private readonly slots: number;
  private readonly most: number;
  private n = 0;
  /** Newest row of every match, and what is in it. */
  private readonly at = new Map<string, number>();
  private readonly value = new Map<string, T | null>();
  private readonly rows = new Map<number, string[]>();
  private readonly dirty = new Set<string>();

  constructor(slots = 32, most = 1_500_000) {
    this.slots = slots;
    this.most = most;
  }

  /** Everything that was running, from the stored rows. */
  load(rows: readonly RingRow<T>[]): T[] {
    for (const r of [...rows].sort((a, b) => a.n - b.n)) {
      this.n = Math.max(this.n, r.n);
      this.rows.set(r.n, Object.keys(r.m));
      for (const [k, v] of Object.entries(r.m)) { this.at.set(k, r.n); this.value.set(k, v); }
    }
    return [...this.value.values()].filter((v): v is T => v !== null);
  }

  set(key: string, value: T | null): void {
    // Never stored, already over: nothing to write.
    if (value === null && !this.at.has(key)) { this.value.delete(key); this.dirty.delete(key); return; }
    this.value.set(key, value);
    this.dirty.add(key);
  }

  get waiting(): boolean { return this.dirty.size > 0; }

  /** The rows to write now: usually one. `slot` is where it goes. */
  flush(): { slot: number; row: RingRow<T> }[] {
    const out: { slot: number; row: RingRow<T> }[] = [];
    while (this.dirty.size > 0) {
      const n = (this.n += 1);
      const old = n - this.slots;
      const keys = (this.rows.get(old) ?? []).filter((k) => {
        if (this.at.get(k) !== old || this.dirty.has(k)) return false;
        // The word "over" is no longer needed once the last row that says otherwise is gone.
        if (this.value.get(k) === null) { this.at.delete(k); this.value.delete(k); return false; }
        return true;
      });
      this.rows.delete(old);
      const row: RingRow<T> = { n, m: {} };
      let size = 0;
      const put = (k: string) => { const v = this.value.get(k) ?? null; row.m[k] = v; size += v === null ? 60 : JSON.stringify(v).length; this.at.set(k, n); this.dirty.delete(k); };
      // What the old row alone still knows must go along, however large.
      for (const k of keys) put(k);
      for (const k of [...this.dirty]) if (size === 0 || size + JSON.stringify(this.value.get(k) ?? null).length <= this.most) put(k); else break;
      this.rows.set(n, Object.keys(row.m));
      out.push({ slot: n % this.slots, row });
    }
    return out;
  }
}
