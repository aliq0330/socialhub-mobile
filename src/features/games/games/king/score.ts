import { byTotal, isComputer, rowOf, signed } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';
import { isTrump, type Contract } from './engine/rules.ts';

export const kingScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const contract = (c: Contract) => (isTrump(c) ? t('arcade.king.trumpOf', { suit: t(`arcade.kit.suit${c}`) }) : t(`arcade.king.c_${c}`));
  return {
    columns: [t('arcade.score.tricks'), ...v.history.map((h) => contract(h.contract))], total: t('arcade.score.points'), now: t('arcade.score.handOf', { n: Math.min(v.hand, v.hands), of: v.hands }), note: t('arcade.score.mostHands', { count: v.hands }),
    groups: [{ rows: byTotal(v.seats.map((p, k) => rowOf(i, p, { cells: [v.tricks[p] ?? 0, ...v.history.map((h) => signed(h.gains[k] ?? 0))], total: v.points[p] ?? 0, ...(isComputer(p) ? { name: t('arcade.king.butler', { n: Number(p.slice(4)) }) } : null) }))) }],
  };
};
