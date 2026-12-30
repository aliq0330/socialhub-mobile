import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { triviaView } from '../../engine/mappers.ts';

export const triviaScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = triviaView(session.view);
  return {
    columns: [t('arcade.score.right')], total: t('arcade.score.points'), now: t('arcade.score.questionOf', { n: Math.min(v.index + 1, v.total), of: v.total }), note: t('arcade.score.triviaNote'),
    groups: [{ rows: byTotal(session.players.map((p) => rowOf(i, p.id, { cells: [v.correctCounts[p.id] ?? 0], total: session.scores[p.id] ?? 0 }))) }],
  };
};
