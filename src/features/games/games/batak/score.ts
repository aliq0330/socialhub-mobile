import { DASH, rowOf, sides, signed } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const batakScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const hands = v.history.slice(-5);
  const from = v.history.length - hands.length;
  const groups = v.sides.map((side, s) => ({
    total: v.points[s] ?? 0,
    rows: side.map((p, n) => rowOf(i, p, {
      cells: [v.bids[p] || DASH, v.tricks[p] ?? 0, ...hands.map((h) => (n === 0 ? signed(h.gains[s] ?? 0) : ''))], total: n === 0 ? (v.points[s] ?? 0) : '',
    })),
  }));
  const columns = [t('arcade.score.bid'), t('arcade.score.tricks'), ...hands.map((_, n) => t('arcade.score.handShort', { n: from + n + 1 }))];
  const now = t('arcade.score.handOf', { n: Math.min(v.hand, v.rounds), of: v.rounds });
  const pairs = v.sides.some((s) => s.length > 1);
  // Alone everybody is one list; pairs share a total.
  return {
    columns, total: t('arcade.score.points'), now, note: t('arcade.score.mostHands', { count: v.rounds }),
    groups: pairs ? sides(groups.map((g, n) => ({ ...g, title: t('arcade.score.pair', { n: n + 1 }) }))) : [{ rows: sides(groups).flatMap((g) => g.rows.map((r) => ({ ...r, lead: g.lead }))) }],
  };
};
