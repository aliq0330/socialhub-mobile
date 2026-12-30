import { ranked, seatRow } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { SEAT_COLORS } from './skins.ts';

export const dragonScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  const place = (s: number) => v.order.indexOf(s);
  return {
    columns: [], total: t('arcade.score.way'), now: t('arcade.score.inNest', { count: v.order.length }), note: t('arcade.score.dragonNote'),
    groups: [{ rows: ranked(v.men.map((_, s) => seatRow(i, s, (b) => t(`arcade.dragon.${b}`), {
      color: SEAT_COLORS[s % SEAT_COLORS.length], tag: place(s) >= 0 ? t('arcade.score.place', { n: place(s) + 1 }) : undefined, cells: [], total: place(s) >= 0 ? '100%' : `${v.way[s] ?? 0}%`,
    })), (r) => { const s = Number(r.key.slice(1)); return place(s) >= 0 ? 1000 - place(s) : (v.way[s] ?? 0); }) }],
  };
};
