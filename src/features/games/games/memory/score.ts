import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { memoryView } from '../../engine/mappers.ts';

export const memoryScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = memoryView(session.view);
  return {
    columns: [t('arcade.score.moves'), t('arcade.score.pairsFound')], total: t('arcade.score.points'), now: t('arcade.score.pairsLeft', { count: v.left }), note: t('arcade.score.mostPoints'),
    groups: [{ rows: byTotal(session.players.map((p) => rowOf(i, p.id, { cells: [v.moves[p.id] ?? 0, v.pairs[p.id] ?? 0], total: session.scores[p.id] ?? 0 }))) }],
  };
};
