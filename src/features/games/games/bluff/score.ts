import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const bluffScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.cards'), t('arcade.score.roundsWon')], total: t('arcade.score.points'), now: t('arcade.score.roundOf', { n: Math.min(v.round, v.rounds), of: v.rounds }), note: t('arcade.score.mostRounds', { count: v.rounds }),
    groups: [{ rows: byTotal(v.seats.map((p) => rowOf(i, p, { cells: [v.counts[p] ?? 0, v.wins[p] ?? 0], total: v.points[p] ?? 0, out: v.gone.includes(p) }))) }],
  };
};
