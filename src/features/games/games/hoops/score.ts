import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';
import { JERSEYS } from './skins.ts';

export const hoopsScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.baskets'), ...Array.from({ length: v.racks }, (_, n) => t('arcade.score.spotShort', { n: n + 1 }))], total: t('arcade.score.points'), now: t('arcade.score.spotOf', { n: Math.min(v.index + 1, v.racks), of: v.racks }), note: t('arcade.score.mostPoints'),
    groups: [{ rows: byTotal(v.players.map((p, n) => rowOf(i, p, {
      color: JERSEYS[n % JERSEYS.length], cells: [`${v.made[p] ?? 0}/${v.thrown[p] ?? 0}`, ...Array.from({ length: v.racks }, (_, r) => v.card[p]?.[r] ?? '')], total: v.points[p] ?? 0, out: v.gone.includes(p),
    }))) }],
  };
};
