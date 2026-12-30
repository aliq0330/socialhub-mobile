import { DASH, byTotal, rowOf, signed } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const colorstormScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.cards'), t('arcade.score.thisRound')], total: t('arcade.score.points'), now: t('arcade.score.roundOf', { n: Math.min(v.round, v.rounds), of: v.rounds }), note: t('arcade.score.mostRounds', { count: v.rounds }),
    groups: [{ rows: byTotal(v.players.map((p) => rowOf(i, p, { cells: [v.counts[p] ?? 0, v.tally ? signed(v.tally.gain[p] ?? 0) : DASH], total: v.points[p] ?? 0, out: v.gone.includes(p) }))) }],
  };
};
