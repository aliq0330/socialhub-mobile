import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { wordView } from '../../engine/mappers.ts';
import { CHALKS } from './skins.ts';

export const wordChainScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = wordView(session.view);
  const order = v.order.length > 0 ? v.order : session.players.map((p) => p.id);
  return {
    columns: [t('arcade.score.lives')], total: t('arcade.score.points'), now: t('arcade.score.wordsPlayed', { count: v.played }), note: t('arcade.score.wordNote'),
    groups: [{ rows: byTotal(order.map((p, n) => rowOf(i, p, { color: CHALKS[n % CHALKS.length], cells: [v.lives[p] ?? 0], total: session.scores[p] ?? 0, out: (v.lives[p] ?? 1) <= 0 || !session.active.includes(p) }))) }],
  };
};
