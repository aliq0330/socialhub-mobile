import { ranked, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';
const WORTH: Readonly<Record<string, number>> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const chessScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  // The board writes white in capitals.
  const has = (side: 'w' | 'b') => v.pos.board.filter((c) => c !== '.' && (c < 'a') === (side === 'w'));
  const worth = (side: 'w' | 'b') => has(side).reduce((a, c) => a + WORTH[c.toLowerCase()]!, 0);
  const row = (p: string, side: 'w' | 'b') => rowOf(i, p, { tag: t(side === 'w' ? 'arcade.score.white' : 'arcade.score.black'), cells: [16 - has(side === 'w' ? 'b' : 'w').length], total: worth(side) });
  return {
    columns: [t('arcade.score.taken')], total: t('arcade.score.worth'), now: t('arcade.score.move', { n: Math.floor(v.log.length / 2) + 1 }), note: t('arcade.score.chessNote'),
    groups: [{ rows: ranked([row(v.white, 'w'), row(v.black, 'b')], (r) => Number(r.total)) }],
  };
};
