import { rowOf, sides } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const pistiScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const pairs = v.sides.some((s) => s.length > 1);
  const groups = sides(v.sides.map((side, s) => ({
    title: pairs ? t('arcade.score.pair', { n: s + 1 }) : undefined, total: v.points[s] ?? 0,
    rows: side.map((p, n) => rowOf(i, p, { cells: n === 0 ? [v.piles[s] ?? 0, v.hits[s]?.length ?? 0] : ['', ''], total: n === 0 ? (v.points[s] ?? 0) : '', out: v.gone.includes(p) })),
  })));
  return {
    columns: [t('arcade.score.cards'), t('arcade.score.pistis')], total: t('arcade.score.points'), now: t('arcade.score.hand', { n: v.hand }), note: t('arcade.score.toTarget', { count: v.target }),
    groups: pairs ? groups : [{ rows: groups.flatMap((g) => g.rows.map((r) => ({ ...r, lead: g.lead }))) }],
  };
};
