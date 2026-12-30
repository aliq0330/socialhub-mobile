import { rowOf, sides } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';
import { TEAMS } from './skins.ts';

export const forbiddenScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: [t('arcade.score.explained'), t('arcade.score.found')], total: t('arcade.score.points'), now: t('arcade.score.turnOf', { n: Math.min(v.turn + 1, v.turns), of: v.turns }), note: t('arcade.score.teamNote'),
    groups: sides(v.teams.map((team, n) => ({
      title: t(n === 0 ? 'arcade.forbidden.team0' : 'arcade.forbidden.team1'), color: TEAMS[n], total: v.points[n] ?? 0,
      rows: team.map((p) => rowOf(i, p, { cells: [v.explained[p] ?? 0, v.found[p] ?? 0], total: (v.explained[p] ?? 0) + (v.found[p] ?? 0), out: v.gone.includes(p) })),
    }))),
  };
};
