import { CARD_H, chance, rack, type Card3 } from '../../../kit/cards3d/places';
import type { Point } from '../../../kit/stage/frame';

import type { TableMeld } from '../engine/engine';

/** Where everything lies at the 51 table: the others along the far side, the melds in the middle, stock and thrown cards before me. Pure. */
export const CORNERS: readonly Point[] = [{ x: -2.75, y: 0.2, z: -1.6 }, { x: 2.75, y: 0.2, z: -1.6 }, { x: 0, y: 1, z: -4 }, { x: -2.3, y: 0, z: 2.3 }, { x: 2.3, y: 0, z: 2.3 }];
export const TARGET: Point = { x: 0, y: 0.1, z: -0.7 };
export const STOCK = [-0.72, 1.62] as const;
export const THROWN = [0.72, 1.62] as const;
export const PILE_SIZE = 1.06;
const AREA = { left: -2.55, right: 2.55, top: -2.55, bottom: 0.72 };

type Place = Omit<Card3, 'key' | 'card' | 'from'>;
export interface Seat { at: readonly [number, number]; name: Point }
export const seatsOf = (others: number): Seat[] => (others === 1 ? [0] : others === 2 ? [-1.35, 1.35] : [-1.95, 0, 1.95]).map((x) => ({ at: [x, -3.35 - (x === 0 ? 0.2 : 0)] as const, name: { x, y: 0.62, z: -3.6 - (x === 0 ? 0.2 : 0) } }));
export const rackOf = (id: string, seat: Seat, count: number): Card3[] => rack({ id, count, at: seat.at, yaw: Math.PI, size: 0.52 });
export const seatSpot = (seat: Seat): Place => ({ place: 'table', x: seat.at[0], y: seat.at[1], h: 0.4, yaw: Math.PI, up: false, size: 0.5 });

/** One group of cards on the table: a meld, or one I have put together but not laid yet (`id` < 0). */
export interface Group { id: number; cards: readonly number[] }
export interface GroupSpot { id: number; x: number; z: number; w: number; h: number; size: number; step: number; cards: readonly number[] }
const STEP = 0.42;
/** All groups in rows, as large as they fit. */
export function placeGroups(groups: readonly Group[]): GroupSpot[] {
  if (groups.length === 0) return [];
  const width = AREA.right - AREA.left;
  for (let size = 0.92; ; size -= 0.03) {
    const gap = 0.2 * size;
    const rows: { list: Group[]; w: number }[] = [];
    for (const g of groups) {
      const w = size * (1 + (g.cards.length - 1) * STEP);
      const row = rows.at(-1);
      if (row && row.w + gap + w <= width) { row.list.push(g); row.w += gap + w; } else rows.push({ list: [g], w });
    }
    const high = size * CARD_H;
    const all = rows.length * high + (rows.length - 1) * gap * 0.7;
    if (all > AREA.bottom - AREA.top && size > 0.4) continue;
    let z = (AREA.top + AREA.bottom) / 2 - Math.min(all, AREA.bottom - AREA.top) / 2 + high / 2;
    return rows.flatMap((row) => {
      let x = -row.w / 2;
      const out = row.list.map((g) => { const w = size * (1 + (g.cards.length - 1) * STEP); const s = { id: g.id, x: x + w / 2, z, w, h: high, size, step: STEP * size, cards: g.cards }; x += w + gap; return s; });
      z += high + gap * 0.7;
      return out;
    });
  }
}
export const inGroup = (s: GroupSpot, i: number): Place => ({ place: 'table', x: s.x - s.w / 2 + s.size / 2 + i * s.step, y: s.z, h: 0.012 * (i + 1), yaw: (chance(`m${s.id}${i}`) - 0.5) * 0.03, up: true, size: s.size });
export const groupAt = (spots: readonly GroupSpot[], x: number, z: number): GroupSpot | null => spots.find((s) => Math.abs(x - s.x) <= s.w / 2 + 0.14 && Math.abs(z - s.z) <= s.h / 2 + 0.14) ?? null;
export const overThrown = (x: number, z: number): boolean => Math.abs(x - THROWN[0]) < 0.95 && Math.abs(z - THROWN[1]) < 1.05;
export const thrownSpot = (card: number, i: number): Place => ({ place: 'table', x: THROWN[0] + (chance(`t${card}`) - 0.5) * 0.2, y: THROWN[1] + (chance(`t${card}`, 2) - 0.5) * 0.16, h: 0.013 * (i + 1), yaw: (chance(`t${card}`, 3) - 0.5) * 0.5, up: true, size: PILE_SIZE });
export const stockSpot = (i: number): Place => ({ place: 'table', x: STOCK[0] + i * 0.002, y: STOCK[1] - i * 0.002, h: 0.013 * i, yaw: 0.02, up: false, size: PILE_SIZE });
