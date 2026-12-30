import { DASH, byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const categoriesScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.filled'), t('arcade.score.thisRound')], total: t('arcade.score.points'), now: t('arcade.score.roundOf', { n: Math.min(v.round, v.rounds), of: v.rounds }), note: t('arcade.score.mostRounds', { count: v.rounds }),
    groups: [{ rows: byTotal(v.players.map((p) => rowOf(i, p, {
      cells: [v.filled[p] ?? 0, v.points ? (v.points[p] ?? []).reduce((a, n) => a + n, 0) : DASH], total: v.total[p] ?? 0, out: v.gone.includes(p),
    }))) }],
  };
};
