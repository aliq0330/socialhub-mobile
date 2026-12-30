import { DASH, seatRow } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { SEAT_COLORS } from './skins.ts';

export const starshipScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  // Only what this phone was told: who is known to be out, and nobody's side before the end.
  return {
    columns: [t('arcade.score.side')], total: t('arcade.score.state'), now: t('arcade.score.jobsDone', { n: v.bar }), note: t('arcade.score.starshipNote'),
    groups: [{ rows: v.out.map((o, s) => seatRow(i, s, (b) => t(`arcade.starship.${b}`), {
      color: SEAT_COLORS[s % SEAT_COLORS.length], cells: [v.sides ? t(v.sides[s] === 1 ? 'arcade.score.traitor' : 'arcade.score.crew') : DASH], total: t(o === 0 ? 'arcade.score.aboard' : o === 1 ? 'arcade.score.frozen' : 'arcade.score.gone'), out: o !== 0,
    })) }],
  };
};
