import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const fourupScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.discs')], total: t('arcade.score.wins'), now: t('arcade.score.roundOf', { n: Math.min(v.round, v.rounds), of: v.rounds }), note: t('arcade.score.mostWins', { count: v.rounds }),
    groups: [{ rows: byTotal(v.players.map((p, n) => rowOf(i, p, { cells: [v.cells.filter((c) => c === n + 1).length], total: v.wins[p] ?? 0 }))) }],
  };
};
