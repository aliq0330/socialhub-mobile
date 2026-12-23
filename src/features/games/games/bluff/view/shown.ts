import type { BluffEvent, View } from '../engine/engine.ts';

/** What the table shows while the events of a move are still being played. Pure. */
export interface Shown {
  round: number;
  pile: number;
  rank: number | null;
  /** Who laid last, and how many. */
  last: { by: string; n: number } | null;
  counts: Record<string, number>;
  /** The last cards, turned over. */
  open: readonly number[] | null;
}

type Seen = Pick<View, 'round' | 'pile' | 'rank' | 'laid' | 'counts'>;
export const fromView = (v: Seen): Shown => ({ round: v.round, pile: v.pile, rank: v.rank, last: v.laid.at(-1) ?? null, counts: v.counts, open: null });

const more = (counts: Record<string, number>, who: string, n: number) => ({ ...counts, [who]: Math.max(0, (counts[who] ?? 0) + n) });
export function apply(s: Shown, e: BluffEvent, v: Seen): Shown {
  switch (e.kind) {
    // The cards are dealt anew: everybody has the same number.
    case 'deal': { const here = Object.keys(s.counts).filter((p) => v.counts[p]! > 0 || p === e.by); const each = Math.min(13, Math.floor(54 / Math.max(1, here.length))); return { round: v.round, pile: 0, rank: null, last: null, open: null, counts: Object.fromEntries(Object.keys(s.counts).map((p) => [p, here.includes(p) ? each : 0])) }; }
    case 'lay': return { ...s, pile: s.pile + e.n!, rank: e.rank!, last: { by: e.by, n: e.n! }, counts: more(s.counts, e.by, -e.n!), open: null };
    case 'call': return { ...s, open: e.cards! };
    case 'burn': return { ...s, pile: 0, rank: null, last: null, open: null };
    default: return s;
  }
}
/** The pile has gone to whoever was wrong. */
export const taken = (s: Shown, e: BluffEvent): Shown => ({ ...s, pile: 0, rank: null, last: null, open: null, counts: more(s.counts, e.to!, e.n!) });
