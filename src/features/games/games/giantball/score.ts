import { byTotal, seatRow, sides } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { TEAMS } from './skins.ts';

export const giantballScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  return {
    columns: [t('arcade.score.goals')], total: t('arcade.score.points'), now: undefined, note: t('arcade.score.goalsTeam'),
    groups: sides([0, 1].map((n) => ({
      title: t(n === 0 ? 'arcade.score.team0' : 'arcade.score.team1'), color: TEAMS[n], total: v.score[n] ?? 0,
      rows: byTotal(v.team.flatMap((x, s) => (x === n ? [seatRow(i, s, (b) => t(`arcade.giantball.${b}`), { cells: [v.goals[s] ?? 0], total: v.points[s] ?? 0, tag: undefined, out: false })] : []))).map((r) => ({ ...r, lead: false })),
    }))),
  };
};
