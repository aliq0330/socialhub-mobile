import { DASH, byTotal, rowOf, signed } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const sketchScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.thisTurn')], total: t('arcade.score.points'), now: t('arcade.score.roundOf', { n: v.lap, of: v.laps }), note: t('arcade.score.sketchNote'),
    groups: [{ rows: byTotal(v.players.map((p) => {
      const got = v.solved.find((x) => x.by === p);
      return rowOf(i, p, { tag: p === v.drawer && v.phase !== 'done' ? t('arcade.score.draws') : undefined, cells: [got ? signed(got.points) : DASH], total: v.points[p] ?? 0, out: v.gone.includes(p) });
    })) }],
  };
};
