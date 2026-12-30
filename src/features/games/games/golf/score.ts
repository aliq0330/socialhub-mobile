import { DASH, byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { LIMIT, type View } from './engine/engine.ts';
import { BALL_INKS } from './skins.ts';

export const golfScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: v.course.map((_, n) => String(n + 1)), total: t('arcade.score.strokes'), now: t('arcade.score.holeOf', { n: Math.min(v.index + 1, v.course.length), of: v.course.length }), note: t('arcade.score.golfNote'),
    groups: [{ rows: byTotal(v.players.map((p, n) => {
      const card = v.card[p] ?? [];
      return rowOf(i, p, { color: BALL_INKS[n % BALL_INKS.length], cells: v.course.map((_, h) => (card[h] === undefined ? '' : card[h] > LIMIT ? DASH : card[h])), total: card.reduce((a, x) => a + x, 0), out: v.gone.includes(p) });
    }), true) }],
  };
};
