import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const backgammonScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.pips')], total: t('arcade.score.points'), now: t('arcade.score.game', { n: v.game }), note: t('arcade.score.toTarget', { count: v.target }),
    groups: [{ rows: byTotal(v.players.map((p) => rowOf(i, p, { cells: [v.pips[p] ?? 0], total: v.points[p] ?? 0 }))) }],
  };
};
