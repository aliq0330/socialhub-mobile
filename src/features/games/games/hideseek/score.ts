import { seatRow } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { SIDE_COLORS } from './view/hud.ts';

export const hideseekScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  return {
    columns: [], total: t('arcade.score.state'), now: t('arcade.score.halfOf', { n: v.half, of: v.halves }), note: t('arcade.score.hideNote'),
    groups: ([0, 1] as const).map((n) => ({
      title: t(n === 0 ? 'arcade.score.hiders' : 'arcade.score.seekers'), color: SIDE_COLORS[n],
      // Halves this side of the table has won so far: the sides change, the four stay together.
      total: v.sheet.filter((h, k) => ((v.half - 1 - k) % 2 === 0 ? h.won : 1 - h.won) === n).length,
      rows: v.side.flatMap((x, s) => (x === n ? [seatRow(i, s, (b) => t(`arcade.hideseek.${b}`), {
        cells: [], total: n === 1 ? t('arcade.score.seeks') : t(v.dead[s] ? 'arcade.score.foundOut' : 'arcade.score.hidden'), out: n === 0 && v.dead[s] === 1,
      })] : [])),
    })),
  };
};
