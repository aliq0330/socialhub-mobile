import { byTotal, ranked, seatRow, sides } from '../../kit/score/rows.ts';
import type { ScoreSource } from '../../kit/score/types.ts';

import type { View } from './engine/sim.ts';
import { SEAT_COLORS, SIDE_COLORS } from './skins.ts';

/** What counts in the passages where something is brought home. */
const COUNT = { kraken: 'colGold', clock: 'colBells', temple: 'colSuns' } as const;

export const dragonScore: ScoreSource = (i) => {
  const { t } = i;
  const v = i.live as View | null;
  if (!v) return null;
  const bot = (b: string) => t(`arcade.dragon.${b as 'bot1'}`);
  if (v.map !== 'dragon') {
    const row = (s: number, color: string) => seatRow(i, s, bot, { color, tag: undefined, cells: [], total: v.won[s] ?? 0 });
    const table = { columns: [], total: t(`arcade.dragon.${COUNT[v.map]}`), now: t(`arcade.dragon.room.map_${v.map}`), note: t(`arcade.dragon.room.map_${v.map}_note`) };
    if (v.map !== 'temple') return { ...table, groups: [{ rows: byTotal(v.men.map((_, s) => row(s, SEAT_COLORS[s % SEAT_COLORS.length]!))) }] };
    // the two sides sit by turns; whoever looks on sees the first as "us"
    const mine = v.me >= 0 ? v.me % 2 : 0;
    return {
      ...table,
      groups: sides([0, 1].map((n) => ({
        title: t(n === mine ? 'arcade.dragon.us' : 'arcade.dragon.them'), color: SIDE_COLORS[n]!, total: v.team[n] ?? 0,
        rows: byTotal(v.men.flatMap((_, s) => (s % 2 === n ? [row(s, SIDE_COLORS[n]!)] : []))).map((r) => ({ ...r, lead: false })),
      }))),
    };
  }
  const place = (s: number) => v.order.indexOf(s);
  return {
    columns: [], total: t('arcade.score.way'), now: t('arcade.score.inNest', { count: v.order.length }), note: t('arcade.score.dragonNote'),
    groups: [{ rows: ranked(v.men.map((_, s) => seatRow(i, s, bot, {
      color: SEAT_COLORS[s % SEAT_COLORS.length], tag: place(s) >= 0 ? t('arcade.score.place', { n: place(s) + 1 }) : undefined, cells: [], total: place(s) >= 0 ? '100%' : `${v.way[s] ?? 0}%`,
    })), (r) => { const s = Number(r.key.slice(1)); return place(s) >= 0 ? 1000 - place(s) : (v.way[s] ?? 0); }) }],
  };
};
