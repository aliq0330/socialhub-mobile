import { byTotal, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';
import { mark, points } from './engine/score.ts';
import { SHOES } from './skins.ts';

export const bowlingScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  return {
    columns: Array.from({ length: v.frames }, (_, n) => String(n + 1)), total: t('arcade.score.points'), now: t('arcade.score.frameOf', { n: Math.min(v.index + 1, v.frames), of: v.frames }), note: t('arcade.score.bowlingNote'),
    groups: [{ rows: byTotal(v.players.map((p, n) => {
      const sheet = v.sheet[p] ?? [];
      return rowOf(i, p, {
        color: SHOES[n % SHOES.length], cells: Array.from({ length: v.frames }, (_, f) => (sheet[f] ?? []).map((_b, k) => mark(sheet[f]!, k, f === v.frames - 1)).join(' ')), total: points(sheet), out: v.gone.includes(p),
      });
    })) }],
  };
};
