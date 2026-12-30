import { byTotal, seatRow } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { ArenaState } from '../../kit/arena/types.ts';

export const headballScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as ArenaState | null;
  if (!v) return null;
  return {
    columns: [], total: t('arcade.score.goals'), note: t('arcade.score.goalsNote'),
    groups: [{ rows: byTotal(v.score.map((n, s) => seatRow(i, s, () => t('arcade.kit.computer', { n: 1 }), { cells: [], total: n }))) }],
  };
};
