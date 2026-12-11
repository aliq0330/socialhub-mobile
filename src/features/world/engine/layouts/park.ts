import type { Rect, Seat } from '../types.ts';

/**
 * The spatial data of the park that the walking engine needs: its solid pieces and its ten seats.
 * The 3D decoration (`rendering/three/decor/park.ts`) is drawn around exactly these numbers.
 * The park is 50 m by 50 m inside a 3 m belt of forest on all four sides (the gate in the south is the only gap): a fountain plaza in the middle, the pond in the north-west
 * with a bench beside it, a gazebo with four benches in the north-east, a playground in the south-east, a picnic table and a chess table on the lawn, four big oaks.
 */

const rect = (cx: number, cz: number, w: number, d: number): Rect => ({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 });

export const PARK_BELT = 3;
export const PARK_POND = { x: -11, z: 10, w: 12, d: 9 } as const;
export const PARK_FOUNTAIN = { x: 0, z: 2, size: 3 } as const;
export const PARK_GAZEBO = { x: 12, z: 12 } as const;
export const PARK_PICNIC = { x: -16, z: -6, w: 2.2, d: 0.9 } as const;
export const PARK_CHESS = { x: 10, z: -2 } as const;
export const PARK_OAKS: ReadonlyArray<readonly [number, number]> = [[-6, -8], [19, 2], [-19, 16], [4, 17]];

export const PARK_COLLIDERS: readonly Rect[] = [
  // the forest belt (it stops 0.1 m short of the boundary: a collider touching the boundary would be drawn as an outer wall)
  rect(-23.4, 0, PARK_BELT, 49.8),
  rect(23.4, 0, PARK_BELT, 49.8),
  rect(0, 23.4, 43.8, PARK_BELT),
  rect(-11.95, -23.4, 19.9, PARK_BELT),
  rect(11.95, -23.4, 19.9, PARK_BELT),
  rect(PARK_POND.x, PARK_POND.z, PARK_POND.w, PARK_POND.d),
  rect(PARK_FOUNTAIN.x, PARK_FOUNTAIN.z, PARK_FOUNTAIN.size, PARK_FOUNTAIN.size),
  rect(PARK_GAZEBO.x, PARK_GAZEBO.z, 1.0, 1.0), // the round table inside the gazebo
  rect(12, -10, 1.0, 3.4), // the slide
  rect(17, -12, 0.4, 4.2), // the swing frame
  rect(17.5, -6, 2, 2), // the climbing frame
  rect(PARK_PICNIC.x, PARK_PICNIC.z, PARK_PICNIC.w, PARK_PICNIC.d),
  rect(PARK_CHESS.x, PARK_CHESS.z, 1.0, 1.0),
  ...PARK_OAKS.map(([x, z]) => rect(x, z, 0.8, 0.8)),
];

/** Gazebo benches `b1`–`b4` facing the middle, picnic seats `n1`–`n4`, pond bench `w1`–`w2`. */
export function parkSeats(): Seat[] {
  const g = PARK_GAZEBO;
  const p = PARK_PICNIC;
  return [
    { id: 'b1', x: g.x, z: g.z - 2.2, rot: 0, zoneId: 'pavilion' },
    { id: 'b2', x: g.x, z: g.z + 2.2, rot: Math.PI, zoneId: 'pavilion' },
    { id: 'b3', x: g.x - 2.2, z: g.z, rot: Math.PI / 2, zoneId: 'pavilion' },
    { id: 'b4', x: g.x + 2.2, z: g.z, rot: -Math.PI / 2, zoneId: 'pavilion' },
    { id: 'n1', x: p.x - 0.8, z: p.z - 0.95, rot: 0, zoneId: 'lawn' },
    { id: 'n2', x: p.x + 0.8, z: p.z - 0.95, rot: 0, zoneId: 'lawn' },
    { id: 'n3', x: p.x - 0.8, z: p.z + 0.95, rot: Math.PI, zoneId: 'lawn' },
    { id: 'n4', x: p.x + 0.8, z: p.z + 0.95, rot: Math.PI, zoneId: 'lawn' },
    { id: 'w1', x: PARK_POND.x - 1.4, z: PARK_POND.z - 5.6, rot: 0, zoneId: 'pond' },
    { id: 'w2', x: PARK_POND.x + 1.4, z: PARK_POND.z - 5.6, rot: 0, zoneId: 'pond' },
  ];
}
