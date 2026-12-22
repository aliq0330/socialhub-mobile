import type { PistiEvent, View } from '../engine/engine.ts';

/** What the table shows while the events of a move are still being played. Pure. */
export interface Shown {
  /** Cards on the pile from below; -1 = face down. `by` = who played it (null: dealt). */
  pile: { card: number; by: string | null }[];
  piles: number[];
  hits: number[][];
}

export const fromView = (v: Pick<View, 'pile' | 'piles' | 'hits'>): Shown => ({ pile: v.pile.map((card) => ({ card, by: null })), piles: v.piles.slice(), hits: v.hits.map((x) => x.slice()) });

/** The card lands (or the hand is dealt). */
export function land(s: Shown, e: PistiEvent): Shown {
  if (e.kind === 'deal' && e.first) return { pile: [-1, -1, -1, e.card!].map((card) => ({ card, by: null })), piles: s.piles.map(() => 0), hits: s.hits.map(() => []) };
  if (e.kind === 'card') return { ...s, pile: [...s.pile, { card: e.card!, by: e.by }] };
  return s;
}

/** The pile goes to its winner. */
export function sweep(s: Shown, e: PistiEvent, side: number): Shown {
  if (!e.takes) return s;
  return { pile: [], piles: s.piles.map((n, i) => (i === side ? n + e.takes! : n)), hits: e.bonus ? s.hits.map((x, i) => (i === side ? [...x, e.card!] : x)) : s.hits };
}
