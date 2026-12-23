import { chance, rack, type Card3 } from '../../../kit/cards3d/places';
import type { Point } from '../../../kit/stage/frame';

/** Where everything lies on the King table: me below, the others left, across and right. Pure. */
export const RACKS: readonly { at: readonly [number, number]; yaw: number }[] = [
  { at: [-2.95, -0.8], yaw: -Math.PI / 2 }, { at: [0, -3.55], yaw: Math.PI }, { at: [2.95, -0.8], yaw: Math.PI / 2 },
];
export const CORNERS: readonly Point[] = [{ x: -2.75, y: 0.6, z: -1 }, { x: 2.75, y: 0.6, z: -1 }, { x: 0, y: 1.2, z: -4.1 }, { x: -2, y: 0, z: 1.9 }, { x: 2, y: 0, z: 1.9 }];
export const TARGET: Point = { x: 0, y: 0.2, z: -0.95 };
/** The names hang over the cards. */
export const ANCHORS: Readonly<Record<string, Point>> = { 0: { x: -2.6, y: 0, z: 0.75 }, 1: { x: 0, y: 1.2, z: -4.1 }, 2: { x: 2.6, y: 0, z: 0.75 } };

export const CENTRE = [0, -0.42] as const;
/** Where the card of chair `i` lies in the trick: 0 me, 1 left, 2 across, 3 right. */
const LANDS = [[0, 1.12, 0.03], [-1.08, 0, 0], [0.05, -1.08, Math.PI + 0.07], [1.08, 0.06, 0]] as const;
export function trickSpot(chair: number, key: string, n: number): Omit<Card3, 'key' | 'card' | 'from'> {
  const [x, z, yaw] = LANDS[chair]!;
  // My neighbours' cards are turned so that I can read them.
  const turn = chair === 0 ? yaw : chair === 2 ? yaw - Math.PI : chair === 1 ? 0.24 : -0.2;
  return { place: 'table', x: CENTRE[0] + x + (chance(key) - 0.5) * 0.14, y: CENTRE[1] + z + (chance(key, 2) - 0.5) * 0.12, h: 0.013 * (n + 1), yaw: turn + (chance(key, 3) - 0.5) * 0.16, up: true, size: 1.5 };
}
const PILES = [[1.95, 1.5, 0], [-2.3, -2.55, Math.PI / 2], [-1.75, -3.45, 0], [2.3, -2.55, Math.PI / 2]] as const;
/** Where trick number `i` of a chair lies: small piles beside the cards, every trick across the one before. */
export function wonSpot(chair: number, i: number): Omit<Card3, 'key' | 'card' | 'from'> {
  const [x, z, yaw] = PILES[chair]!;
  return { place: 'table', x: x + (chance(`w${chair}${i}`) - 0.5) * 0.1, y: z + (chance(`w${chair}${i}`, 2) - 0.5) * 0.1, h: i * 0.03, yaw: yaw + (i % 2 ? 0.5 : -0.2), up: false, size: 0.62 };
}
export const wonPile = (chair: number, tricks: number): Card3[] => Array.from({ length: Math.max(0, tricks) }, (_, i) => ({ key: `w${chair}-${i}`, card: -1, ...wonSpot(chair, i) }));
export const rackOf = (chair: number, count: number): Card3[] => rack({ id: `r${chair}`, count, ...RACKS[chair - 1]! });
