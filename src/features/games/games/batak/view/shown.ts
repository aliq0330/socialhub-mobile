import type { BatakEvent, View } from '../engine/engine.ts';

/** What the table shows while the events of a move are still being played. Pure. */
export interface Shown {
  trick: { by: string; card: number }[];
  tricks: Record<string, number>;
  bids: Record<string, number>;
  trump: number | null;
}

export const fromView = (v: Pick<View, 'trick' | 'tricks' | 'bids' | 'trump'>): Shown => ({ trick: v.trick, tricks: v.tricks, bids: v.bids, trump: v.trump });

export function apply(s: Shown, e: BatakEvent, fixed: boolean): Shown {
  switch (e.kind) {
    case 'deal': return { trick: [], tricks: Object.fromEntries(Object.keys(s.tricks).map((k) => [k, 0])), bids: {}, trump: fixed ? 0 : null };
    case 'bid': return { ...s, bids: { ...s.bids, [e.by]: e.value! } };
    case 'trump': return { ...s, trump: e.value! };
    case 'card': return { ...s, trick: [...s.trick, { by: e.by, card: e.card! }] };
    case 'trick': return { ...s, trick: [], tricks: { ...s.tricks, [e.by]: (s.tricks[e.by] ?? 0) + 1 } };
    default: return s;
  }
}
