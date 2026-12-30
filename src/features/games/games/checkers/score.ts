import { ranked, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';
import { startBoard } from './engine/board.ts';

export const checkersScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const full = startBoard(v.rules).filter((c) => c === 'w').length;
  const count = (test: (c: string) => boolean) => v.board.filter(test).length;
  const [white, black] = [count((c) => c === 'w' || c === 'W'), count((c) => c === 'b' || c === 'B')];
  const rows = [
    rowOf(i, v.white, { tag: t('arcade.score.white'), cells: [Math.max(0, full - black), count((c) => c === 'W')], total: white }),
    rowOf(i, v.black, { tag: t('arcade.score.black'), cells: [Math.max(0, full - white), count((c) => c === 'B')], total: black }),
  ];
  return { columns: [t('arcade.score.taken'), t('arcade.score.kings')], total: t('arcade.score.left'), note: t('arcade.score.checkersNote'), groups: [{ rows: ranked(rows, (r) => Number(r.total)) }] };
};
