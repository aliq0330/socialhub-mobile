import { seatRow, sides } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { SIDES } from './skins.ts';

export const copsrobbersScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  // The sides change at half-time; the gold stays with the four who brought it home.
  const mine = (n: 0 | 1): 0 | 1 => (v.half === 2 ? (1 - n) as 0 | 1 : n);
  return {
    columns: [], total: '', now: v.half === 3 ? t('arcade.score.lastRound') : t('arcade.score.halfOf', { n: v.half, of: 2 }), note: t('arcade.score.goldNote'),
    groups: sides(([0, 1] as const).map((n) => ({
      title: v.half === 3 ? t(n === 0 ? 'arcade.score.robbers' : 'arcade.score.cops') : t(n === 0 ? 'arcade.copsrobbers.teamA' : 'arcade.copsrobbers.teamB'),
      color: SIDES[mine(n)], total: v.half === 3 ? undefined : (v.loot[n] ?? 0),
      rows: v.side.flatMap((x, s) => (x === mine(n) ? [seatRow(i, s, (b) => t(`arcade.copsrobbers.${b}`), { cells: [], total: '', tag: x === 0 && ((v.men[s]?.f ?? 0) & 8) ? t('arcade.score.jailed') : undefined })] : [])),
    }))),
  };
};
