import { byTotal, seatRow } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { SEAT_COLORS } from './skins.ts';

export const korebeScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  return {
    columns: [], total: t('arcade.score.points'), note: t('arcade.score.korebeNote'),
    groups: [{ rows: byTotal(v.score.map((n, s) => seatRow(i, s, (b) => t(`arcade.korebe.${b === 'bot8' ? 'bot1' : b}`), { color: SEAT_COLORS[s % SEAT_COLORS.length], tag: v.ebe === s ? t('arcade.score.blindfolded') : undefined, cells: [], total: n }))) }],
  };
};
