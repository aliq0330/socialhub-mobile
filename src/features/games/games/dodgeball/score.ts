import { byTotal, seatRow, sides } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { TEAMS } from './skins.ts';

export const dodgeballScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  return {
    columns: [], total: t('arcade.score.points'), now: t('arcade.score.roundWins', { n: v.round }), note: t('arcade.score.roundsTeam'),
    groups: sides([0, 1].map((n) => ({
      title: t(n === 0 ? 'arcade.score.court0' : 'arcade.score.court1'), color: TEAMS[n], total: v.wins[n] ?? 0,
      rows: byTotal(v.team.flatMap((x, s) => (x === n ? [seatRow(i, s, (b) => t(`arcade.dodgeball.${b}`), { cells: [], total: v.score[s] ?? 0, tag: (v.men[s]?.m ?? 0) >= 4 ? t('arcade.score.outNow') : undefined, out: (v.men[s]?.m ?? 0) >= 4 })] : []))).map((r) => ({ ...r, lead: false })),
    }))),
  };
};
