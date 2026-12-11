import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the wedding registry office that the walking engine needs: its solid furniture, its 35 seats and the dais.
 * The 3D decoration (`rendering/three/decor/wedding.ts`) is drawn around exactly these numbers.
 */

const HX = 9;
const HZ = 12;

/** The raised dais behind the ceremony table: 0.2 m high, with a 0.5 m ramp in front and on each side. */
export const WEDDING_DAIS: RaisedArea = { rect: { minX: -4.5, maxX: 4.5, minZ: 7.6, maxZ: HZ }, height: 0.2, ramp: 0.5, sideRamp: 0.5 };

/** Solid furniture the layout must collide with (kept next to the decoration so the two cannot drift apart). */
export const WEDDING_COLLIDERS: readonly Rect[] = [
  { minX: -2.3, maxX: 2.3, minZ: 8.8, maxZ: 10 }, // the registrar's desk
  ...[-4.2, -1.4, 1.4, 4.0].flatMap((z) => [-1.5, 1.5].map((x) => ({ minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2 }))), // flower stands
  { minX: -3.9, maxX: -2.5, minZ: -10.95, maxZ: -10.25 }, // guestbook table
  { minX: 7.25, maxX: 8.15, minZ: -7.3, maxZ: -5.1 }, // cake table
  ...[
    [-HX + 0.9, -HZ + 0.9],
    [-HX + 0.9, HZ - 0.9],
    [HX - 0.9, HZ - 0.9],
    [HX - 0.9, -HZ + 0.9],
  ].map(([x, z]) => ({ minX: x! - 0.35, maxX: x! + 0.35, minZ: z! - 0.35, maxZ: z! + 0.35 })), // corner plants
];

const GUEST_ROWS = [-4.2, -2.5, -0.8, 0.9, 2.6];
const GUEST_COLS = [-4.5, -3.75, -3.0, 3.0, 3.75, 4.5];

/** The 35 seats: 30 for guests (five rows, two blocks of three), two for the partners, two for the witnesses, one for the registrar. The last five are for the ceremony party (see `canUseSeat`). */
export function weddingSeats(): Seat[] {
  const seats: Seat[] = [];
  GUEST_ROWS.forEach((z, r) => GUEST_COLS.forEach((x, c) => seats.push({ id: `guest-${r + 1}-${c + 1}`, x, z, rot: 0, zoneId: 'guest-seating', role: 'guest' })));
  seats.push({ id: 'partner-1', x: -1.15, z: 5.3, rot: 0, zoneId: 'ceremony-table', role: 'partner' }, { id: 'partner-2', x: 1.15, z: 5.3, rot: 0, zoneId: 'ceremony-table', role: 'partner' });
  seats.push({ id: 'witness-1', x: -3.5, z: 9.3, rot: Math.PI / 2, zoneId: 'ceremony-table', role: 'witness' }, { id: 'witness-2', x: 3.5, z: 9.3, rot: -Math.PI / 2, zoneId: 'ceremony-table', role: 'witness' });
  seats.push({ id: 'registrar', x: 0, z: 10.6, rot: Math.PI, zoneId: 'ceremony-table', role: 'registrar' });
  return seats;
}

