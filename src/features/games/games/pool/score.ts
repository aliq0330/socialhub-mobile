import { DASH, byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { left, type View } from './engine/engine.ts';

export const poolScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const nine = v.layout.filter((x, n) => n > 0 && x).length;
  return {
    columns: [t('arcade.score.ballsLeft')], total: t('arcade.score.frames'), now: t('arcade.score.frame', { n: v.frame }), note: t('arcade.score.framesNote', { count: v.target }),
    groups: [{ rows: byTotal(v.players.map((p) => {
      const kind = v.groups?.[p];
      return rowOf(i, p, { tag: kind ? t(kind === 'solid' ? 'arcade.score.solid' : 'arcade.score.stripe') : undefined, cells: [v.mode === 'nine' ? nine : kind ? left(v.layout, kind).length : DASH], total: v.wins[p] ?? 0 });
    })) }],
  };
};
