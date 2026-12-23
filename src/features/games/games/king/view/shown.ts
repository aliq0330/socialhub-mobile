import type { KingEvent, View } from '../engine/engine.ts';
import type { Contract } from '../engine/rules.ts';

/** What the table shows while the events of a move are still being played. Pure. */
export interface Shown {
  trick: { by: string; card: number }[];
  tricks: Record<string, number>;
  gains: Record<string, number>;
  contract: Contract | null;
}

export const fromView = (v: Pick<View, 'trick' | 'tricks' | 'gains' | 'contract'>): Shown => ({ trick: v.trick, tricks: v.tricks, gains: v.gains, contract: v.contract });

export function apply(s: Shown, e: KingEvent): Shown {
  const none = () => Object.fromEntries(Object.keys(s.tricks).map((k) => [k, 0]));
  switch (e.kind) {
    case 'deal': return { trick: [], tricks: none(), gains: none(), contract: null };
    case 'choose': return { ...s, contract: e.contract! };
    case 'card': return { ...s, trick: [...s.trick, { by: e.by, card: e.card! }] };
    case 'trick': return { ...s, trick: [], tricks: { ...s.tricks, [e.by]: (s.tricks[e.by] ?? 0) + 1 }, gains: { ...s.gains, [e.by]: (s.gains[e.by] ?? 0) + (e.points ?? 0) } };
    default: return s;
  }
}
