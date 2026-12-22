/**
 * The palace hall of Körebe as the rules see it (metres; x to the right, z towards the open side). The picture of the same hall is built from the same
 * numbers by `tools/games/korebe/hall.py`; a test compares the two.
 */
export const HALL = { hx: 7, hz: 5 } as const;
/** Where feet can go: the divans along the back and the sides keep people off the walls. */
export const FLOOR = { x: 6.0, back: -4.0, front: 4.55 } as const;
export const BODY = 0.3;

export interface Round { x: number; z: number; r: number }
export const FOUNTAIN: Round = { x: 0, z: 0, r: 1.05 };
export const COLUMNS: readonly Round[] = [{ x: -3.3, z: -2.2, r: 0.34 }, { x: 3.3, z: -2.2, r: 0.34 }, { x: -3.3, z: 2.3, r: 0.34 }, { x: 3.3, z: 2.3, r: 0.34 }];
export const TABLES: readonly Round[] = [{ x: -5.0, z: -3.15, r: 0.46 }, { x: 5.0, z: -3.15, r: 0.46 }];
export const BLOCKS: readonly Round[] = [FOUNTAIN, ...COLUMNS, ...TABLES];

/** Carpets swallow half of a step's sound: centre and half size. */
export const CARPETS: readonly { x: number; z: number; w: number; d: number }[] = [
  { x: 0, z: 3.2, w: 2.55, d: 1.08 }, { x: 0, z: -2.75, w: 2.55, d: 1.08 }, { x: -4.95, z: 0.1, w: 0.95, d: 2.25 }, { x: 4.95, z: 0.1, w: 0.95, d: 2.25 },
];
export const onCarpet = (x: number, z: number): boolean => CARPETS.some((c) => Math.abs(x - c.x) < c.w && Math.abs(z - c.z) < c.d);
/** The water covers the sounds around it. */
export const SPLASH = 2.1;
export const atWater = (x: number, z: number): boolean => x * x + z * z < SPLASH * SPLASH;

/** Puts a body back where it can stand; true when it touched something. */
export function settle(p: { x: number; z: number }): boolean {
  let hit = false;
  for (const b of BLOCKS) {
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const min = b.r + BODY;
    if (d < min) {
      const k = d > 1e-6 ? min / d : 0;
      p.x = d > 1e-6 ? b.x + dx * k : b.x + min;
      p.z = b.z + dz * k;
      hit = true;
    }
  }
  if (p.x < -FLOOR.x) { p.x = -FLOOR.x; hit = true; } else if (p.x > FLOOR.x) { p.x = FLOOR.x; hit = true; }
  if (p.z < FLOOR.back) { p.z = FLOOR.back; hit = true; } else if (p.z > FLOOR.front) { p.z = FLOOR.front; hit = true; }
  return hit;
}
