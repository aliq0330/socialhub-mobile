import type { RaisedArea, Rect, Seat } from '../types.ts';

/**
 * The spatial data of the courtroom that the walking engine needs: its solid furniture, its 35 seats, the judge's dais and the witness stand.
 * The 3D decoration (`rendering/three/decor/courtroom.ts`) is drawn around exactly these numbers.
 * The hall is 20 m wide and 22 m deep; the entrance is at -z, the judge's bench at +z.
 */

const HX = 10;
const HZ = 11;

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

/** The judge's dais: 0.5 m high, with a 0.8 m ramp in front and 0.5 m ramps on both sides. */
export const COURT_DAIS: RaisedArea = { rect: { minX: -5.2, maxX: 5.2, minZ: 7.6, maxZ: HZ }, height: 0.5, ramp: 0.8, sideRamp: 0.5 };

/** The witness stand: 0.45 m high, open at its back (towards the judge's wall), where a short ramp leads up into it. */
export const COURT_WITNESS_STAND: RaisedArea = { rect: { minX: 5.7, maxX: 7.7, minZ: 5.5, maxZ: 7.3 }, height: 0.45, ramp: 0.4, fromBack: true };

/** Solid furniture the layout must collide with (kept next to the decoration so the two cannot drift apart). */
export const COURT_COLLIDERS: readonly Rect[] = [
  rect(0, 8.55, 7.6, 1.2), // the judge's bench
  rect(-3, 6.2, 3.2, 1.0), // the clerk's desk
  rect(-3.8, 3.7, 3.4, 1.0), // the prosecution's table
  rect(3.8, 3.7, 3.4, 1.0), // the defence's table
  rect(-5.15, 1.0, 8.9, 0.24), // the bar rail, left of the gate
  rect(5.15, 1.0, 8.9, 0.24), // the bar rail, right of the gate
  { minX: 5.72, maxX: 5.9, minZ: 5.5, maxZ: 7.3 }, // witness stand: left panel
  { minX: 7.5, maxX: 7.68, minZ: 5.5, maxZ: 7.3 }, // witness stand: right panel
  { minX: 5.72, maxX: 7.68, minZ: 5.5, maxZ: 5.68 }, // witness stand: front panel (towards the room)
  rect(-HX + 0.55, 8.6, 0.5, 4.0), // the bookcase
  rect(-5.8, 9.9, 0.9, 0.9), // flag base
  rect(5.8, 9.9, 0.9, 0.9), // flag base
  ...[
    [HX - 0.9, 10.0],
    [-HX + 0.9, -HZ + 1],
    [HX - 0.9, -HZ + 1],
  ].map(([x, z]) => rect(x!, z!, 0.7, 0.7)), // plants
];

const GALLERY_ROWS = [-0.1, -1.45, -2.8, -4.15];
const GALLERY_COLS = [-2.85, -2.05, -1.25, 1.25, 2.05, 2.85];

/** The 35 seats: 24 in the public gallery (four rows, two blocks of three), six at the lawyers' tables, one on the witness stand, three on the judge's bench and one for the clerk. The bench and the clerk are for the host and the moderators (see `canUseSeat`). */
export function courtroomSeats(): Seat[] {
  const seats: Seat[] = [];
  GALLERY_ROWS.forEach((z, r) => GALLERY_COLS.forEach((x, c) => seats.push({ id: `gallery-${r + 1}-${c + 1}`, x, z, rot: 0, zoneId: 'gallery' })));
  [-4.8, -3.8, -2.8].forEach((x, i) => seats.push({ id: `prosecution-${i + 1}`, x, z: 2.75, rot: 0, zoneId: 'tables' }));
  [2.8, 3.8, 4.8].forEach((x, i) => seats.push({ id: `defence-${i + 1}`, x, z: 2.75, rot: 0, zoneId: 'tables' }));
  seats.push({ id: 'witness-stand', x: 6.7, z: 6.55, rot: Math.PI, zoneId: 'witness-stand' });
  seats.push({ id: 'judge', x: 0, z: 9.75, rot: Math.PI, zoneId: 'bench', role: 'judge' });
  seats.push({ id: 'bench-1', x: -2.4, z: 9.75, rot: Math.PI, zoneId: 'bench', role: 'judge' }, { id: 'bench-2', x: 2.4, z: 9.75, rot: Math.PI, zoneId: 'bench', role: 'judge' });
  seats.push({ id: 'clerk', x: -3, z: 6.8, rot: Math.PI, zoneId: 'bench', role: 'clerk' });
  return seats;
}
