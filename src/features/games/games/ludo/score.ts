import { ranked, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import { TRACK, type View } from './engine/engine.ts';
import { PAWN_INKS } from './skins.ts';

export const ludoScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const home = (p: string) => (v.pawns[p] ?? []).filter((x) => x >= TRACK).length;
  const place = (p: string) => v.finished.indexOf(p);
  const way = (p: string) => (place(p) >= 0 ? 1e4 - place(p) : home(p) * 1000 + (v.pawns[p] ?? []).reduce((a, x) => a + Math.max(0, x), 0));
  return {
    columns: [t('arcade.score.onTrack')], total: t('arcade.score.home'), note: t('arcade.score.ludoNote'),
    groups: [{ rows: ranked(v.players.map((p) => rowOf(i, p, {
      color: PAWN_INKS[v.color[p]!], tag: place(p) >= 0 ? t('arcade.score.place', { n: place(p) + 1 }) : undefined, cells: [(v.pawns[p] ?? []).filter((x) => x >= 0 && x < TRACK).length], total: `${home(p)}/4`, out: v.gone.includes(p),
    })), (r) => way(r.key)) }],
  };
};
