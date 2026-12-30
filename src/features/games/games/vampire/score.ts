import { DASH, ranked, rowOf } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/engine.ts';

export const vampireScore: ScoreSource = (i) => {
  const { t, session } = i;
  const v = session.view as View;
  const end = v.phase === 'done';
  const alive = (p: string) => !v.dead[p];
  // Who is what stays hidden until the end: the table says only what the whole village has seen.
  return {
    columns: [t('arcade.score.role')], total: end ? t('arcade.score.points') : t('arcade.score.state'), now: end ? undefined : t('arcade.score.day', { n: v.day }), note: t('arcade.score.vampireNote'),
    groups: [{ rows: ranked(v.seats.map((p) => rowOf(i, p, {
      cells: [end && v.known[p] ? t(`arcade.vampire.role_${v.known[p]!}`) : DASH], total: end ? (session.scores[p] ?? 0) : t(alive(p) ? 'arcade.score.alive' : 'arcade.score.dead'), out: !alive(p),
    })), (r) => (end ? session.scores[r.key] ?? 0 : alive(r.key) ? 1 : 0)).map((r) => (end ? r : { ...r, lead: false })) }],
  };
};
