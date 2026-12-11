import type { Rect, Seat } from '../types.ts';

/**
 * The spatial data of the shopping mall that the walking engine needs: its solid pieces and its seats.
 * The 3D decoration (`rendering/three/decor/shoppingMall.ts`) is drawn around exactly these numbers.
 * The mall is 44 m by 30 m: three shops along the north wall (clothing, food court, electronics) and two along the south wall (books, sports) with the entrance hall between them,
 * the fountain in the middle, two kiosks, four big planters, the information desk by the door and an escalator in the north-east corridor.
 * Five benches face the fountain and four chairs stand at the two food-court tables in front of the food shop.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

/** The five shops: centre x and z, 8 m wide and 4.8 m deep; the northern ones stop 0.2 m short of the wall, the southern ones likewise. */
export const MALL_SHOPS: ReadonlyArray<{ id: string; x: number; z: number }> = [
  { id: 'clothing', x: -14, z: 12.4 },
  { id: 'food', x: 0, z: 12.4 },
  { id: 'tech', x: 14, z: 12.4 },
  { id: 'books', x: -14, z: -12.4 },
  { id: 'sports', x: 14, z: -12.4 },
];
export const MALL_SHOP = { w: 8, d: 4.8 } as const;
export const MALL_FOUNTAIN = { x: 0, z: 0, size: 3.6 } as const;
export const MALL_KIOSKS: ReadonlyArray<readonly [number, number]> = [[-9, 2], [9, 2]];
export const MALL_PLANTERS: ReadonlyArray<readonly [number, number]> = [[-6, 6], [6, 6], [-6, -6], [6, -6]];
export const MALL_INFO = { x: 6.5, z: -12.6, w: 2.4, d: 1.0 } as const;
export const MALL_ESCALATOR = { x: 7, z: 12.4, w: 2.6, d: 4.6 } as const;
export const MALL_TABLES: ReadonlyArray<readonly [number, number]> = [[-2.2, 7.6], [2.2, 7.6]];

export const MALL_COLLIDERS: readonly Rect[] = [
  ...MALL_SHOPS.map((s) => rect(s.x, s.z, MALL_SHOP.w, MALL_SHOP.d)),
  rect(MALL_FOUNTAIN.x, MALL_FOUNTAIN.z, MALL_FOUNTAIN.size, MALL_FOUNTAIN.size),
  ...MALL_KIOSKS.map(([x, z]) => rect(x, z, 2.4, 1.2)),
  ...MALL_PLANTERS.map(([x, z]) => rect(x, z, 1.2, 1.2)),
  rect(MALL_INFO.x, MALL_INFO.z, MALL_INFO.w, MALL_INFO.d),
  rect(MALL_ESCALATOR.x, MALL_ESCALATOR.z, MALL_ESCALATOR.w, MALL_ESCALATOR.d),
  ...MALL_TABLES.map(([x, z]) => rect(x, z, 0.9, 0.9)),
];

/** Benches `b1`–`b5` facing the fountain (north), food-court chairs `f1`–`f4` facing their table. */
export function mallSeats(): Seat[] {
  const seats: Seat[] = [];
  for (let i = 0; i < 5; i += 1) seats.push({ id: `b${i + 1}`, x: -8 + i * 4, z: -3, rot: 0, zoneId: 'benches' });
  MALL_TABLES.forEach(([x, z], t) => {
    seats.push({ id: `f${t * 2 + 1}`, x: x - 0.9, z, rot: Math.PI / 2, zoneId: 'food-court' }, { id: `f${t * 2 + 2}`, x: x + 0.9, z, rot: -Math.PI / 2, zoneId: 'food-court' });
  });
  return seats;
}
