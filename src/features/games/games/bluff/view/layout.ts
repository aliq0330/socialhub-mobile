import { chance, rack, type Card3 } from '../../../kit/cards3d/places';
import type { Point } from '../../../kit/stage/frame';

/** Where everything lies at the Blöf table: up to five others round the far side, the pile in the middle. Pure. */
export const PILE = [0, -0.45] as const;
export const CORNERS: readonly Point[] = [{ x: -2.75, y: 0.4, z: -0.6 }, { x: 2.75, y: 0.4, z: -0.6 }, { x: 0, y: 1.1, z: -4.1 }, { x: -1.6, y: 0, z: 1.55 }, { x: 1.6, y: 0, z: 1.55 }];
export const TARGET: Point = { x: 0, y: 0.2, z: -1.1 };
const ANGLES: Readonly<Record<number, readonly number[]>> = { 1: [90], 2: [142, 38], 3: [176, 90, 4], 4: [180, 122, 58, 0], 5: [186, 140, 90, 40, -6] };

export interface Seat { at: readonly [number, number]; yaw: number; size: number; name: Point; side: 'over' | 'under' }
export function seatsOf(others: number): Seat[] {
  return (ANGLES[others] ?? ANGLES[5]!).map((deg) => {
    const a = (deg * Math.PI) / 180;
    const [x, z] = [Math.cos(a) * 2.5, -0.9 - Math.sin(a) * 2.55];
    const top = Math.sin(a) > 0.55;
    // The lower edge of the cards looks outwards.
    return { at: [x, z], yaw: Math.PI / 2 + a, size: others > 3 ? 0.66 : 0.82, name: top ? { x, y: others > 3 ? 0.75 : 0.95, z: z - 0.45 } : { x: x * 1.02, y: 0, z: z + (others > 3 ? 0.95 : 1.15) }, side: top ? 'over' : 'under' } as Seat;
  });
}
export const rackOf = (chair: number, seat: Seat, count: number): Card3[] => rack({ id: `r${chair}`, count, at: seat.at, yaw: seat.yaw, size: seat.size, most: 12 });

type Place = Omit<Card3, 'key' | 'card' | 'from'>;
/** The untidy heap in the middle. */
export function pileSpot(i: number): Place {
  const k = `p${i}`;
  const wide = Math.min(0.62, 0.22 + i * 0.03);
  return { place: 'table', x: PILE[0] + (chance(k) - 0.5) * wide * 2, y: PILE[1] + (chance(k, 2) - 0.5) * wide * 1.6, h: 0.013 * i, yaw: (chance(k, 3) - 0.5) * 2.6, up: false, size: 1.42 };
}
/** The last cards, turned over for everybody to see. */
export function openSpot(i: number, n: number, high: number): Place {
  const k = i - (n - 1) / 2;
  return { place: 'table', x: PILE[0] + k * Math.min(1.36, 4.6 / n), y: PILE[1] + 0.75 + Math.abs(k) * 0.06, h: high + 0.12 + i * 0.013, yaw: -k * 0.07, up: true, size: 1.5 };
}
export const goneSpot = (seat: Seat | null, i: number): Place => (seat
  ? { place: 'table', x: seat.at[0], y: seat.at[1], h: 0.3 + i * 0.01, yaw: seat.yaw, up: false, size: 0.4 }
  : { place: 'table', x: 9 + chance(`g${i}`), y: -5 + chance(`g${i}`, 2) * 2, h: 0.4, yaw: chance(`g${i}`, 3) * 6, up: false, size: 0.9 });
