import { DASH, byTotal, rowOf, signed } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const rummy51Score: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.cards'), t('arcade.score.thisHand')], total: t('arcade.score.penalty'), now: t('arcade.score.handOf', { n: Math.min(v.round, v.rounds), of: v.rounds }), note: t('arcade.score.leastPenalty', { count: v.rounds }),
    groups: [{ rows: byTotal(v.seats.map((p) => rowOf(i, p, {
      tag: v.opened.includes(p) ? t('arcade.score.opened') : undefined, cells: [v.counts[p] ?? 0, v.result ? signed(v.result.costs[p] ?? 0) : DASH], total: v.points[p] ?? 0, out: v.gone.includes(p),
    })), true) }],
  };
};
