import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { landOf, wealth, type View } from './engine/engine.ts';
import { SEAT_INKS } from './skins.ts';

export const estateScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.cash'), t('arcade.score.deeds')], total: t('arcade.score.wealth'), now: v.rounds > 0 ? t('arcade.score.roundOf', { n: Math.min(v.round, v.rounds), of: v.rounds }) : t('arcade.score.round', { n: v.round }), note: t('arcade.score.estateNote'),
    groups: [{ rows: byTotal(v.players.map((p, n) => rowOf(i, p, { color: SEAT_INKS[n % SEAT_INKS.length], cells: [v.cash[p] ?? 0, landOf(v, p).length], total: wealth(v, p), out: v.out.includes(p) }))) }],
  };
};
