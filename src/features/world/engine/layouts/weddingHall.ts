import type { RaisedArea, Seat } from '../types.ts';

import { round } from './builder.ts';

/**
 * Seats of the wedding hall (24 m by 30 m): the stage with the couple's table at +z, a dance floor in front of it, ten round tables around it
 * and the welcome area at the doors (-z). The building is tools/venues/scenes/wedding_registry_office.py.
 */

/** The stage: 0.3 m high with a carpeted ramp of 0.9 m in front of it. */
export const WEDDING_STAGE: RaisedArea = { rect: { minX: -7.2, maxX: 7.2, minZ: 9.4, maxZ: 15 }, height: 0.3, ramp: 0.9 };

/** Middles of the ten round guest tables. */
export const WEDDING_TABLES: ReadonlyArray<readonly [number, number]> = [
  [-8.7, 6.2], [8.7, 6.2], [-8.7, 1.8], [8.7, 1.8], [-8.7, -2.6], [8.7, -2.6], [-4.3, -5.0], [4.3, -5.0], [-8.7, -7.2], [8.7, -7.2],
];

/** 60 guests at the round tables; the couple, two witnesses and the registrar sit behind the long table on the stage and look at their guests (see `canUseSeat`). */
export function weddingSeats(): Seat[] {
  const table = { zoneId: 'ceremony-table' };
  return [
    ...WEDDING_TABLES.flatMap(([x, z], t) => round(`guest-${t + 1}`, x, z, 1.28, 6, 'guest-seating', Math.PI / 6).map((s): Seat => ({ ...s, role: 'guest' }))),
    { id: 'partner-1', x: -0.55, z: 12.35, rot: Math.PI, role: 'partner', ...table },
    { id: 'partner-2', x: 0.55, z: 12.35, rot: Math.PI, role: 'partner', ...table },
    { id: 'witness-1', x: -1.75, z: 12.35, rot: Math.PI, role: 'witness', ...table },
    { id: 'witness-2', x: 1.75, z: 12.35, rot: Math.PI, role: 'witness', ...table },
    { id: 'registrar', x: 3.15, z: 11.6, rot: -Math.PI / 2, role: 'registrar', ...table },
  ];
}
