import { ranked, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const mangalaScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const half = (n: number): string => `${Math.floor(n / 2)}${n % 2 ? '½' : ''}`;
  return {
    columns: Array.from({ length: v.sets }, (_, n) => t('arcade.score.setShort', { n: n + 1 })), total: t('arcade.score.points'), now: t('arcade.score.setOf', { n: Math.min(v.set, v.sets), of: v.sets }), note: t('arcade.score.mangalaNote'),
    groups: [{ rows: ranked(v.players.map((p, k) => rowOf(i, p, { cells: Array.from({ length: v.sets }, (_, n) => v.history[n]?.[k as 0 | 1] ?? ''), total: half(v.points[p] ?? 0) })), (r) => v.points[r.key] ?? 0) }],
  };
};
