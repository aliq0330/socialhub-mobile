import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { FLEET, type View } from './engine/engine.ts';

export const battleshipScore: ScoreSource = (i) => {
  const { t, session, me } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.shots'), t('arcade.score.hits')], total: t('arcade.score.sunk'), note: t('arcade.score.fleetNote', { count: FLEET.length }),
    // What a player has reached stands on the other one's sea.
    groups: [{ rows: byTotal(v.order.map((p) => {
      const seas = v.order.filter((q) => q !== p).map((q) => v.seas[q]);
      const shots = seas.flatMap((s) => s?.shots ?? []);
      return rowOf(i, p, { mine: p === me, cells: [shots.length, shots.filter((s) => s.hit).length], total: seas.reduce((a, s) => a + (s?.sunk.length ?? 0), 0) });
    })) }],
  };
};
