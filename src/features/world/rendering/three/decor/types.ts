import type { RaisedArea } from '../../../engine/types.ts';

/** A word on a wall or over a counter ("Registrar", "Memory wall"): an ordinary translated text on top of the 3D view, near the thing it names. Engine coordinates. */
export interface DecorSign {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Shown only while the camera is within this many metres. */
  within: number;
}

/**
 * What the app has to know about a dressed venue besides its scene file (`assets/venues/<id>`, built by `tools/venues`): where the floor is not flat,
 * how high its seats are and the words that hang in it.
 */
export interface VenueDecor {
  venueId: string;
  raised: readonly RaisedArea[];
  /** Top of a seat's cushion (metres above the floor under it): where a seated avatar's hips go. */
  seatTop(seatId: string): number;
  signs: readonly DecorSign[];
}

/**
 * Height of the ground at (x, z): 0 on the flat floor, up to the area's height on a raised area, a slope on its ramps (front and, when it has them, the two sides).
 * An area with `base` starts its ramp at that height instead of 0 (a step of a stepped floor); one with `fromBack` is the same area seen the other way round (rises towards -z).
 */
export function groundHeight(decor: Pick<VenueDecor, 'raised'> | null | undefined, x: number, z: number): number {
  if (!decor) return 0;
  let h = 0;
  for (const r of decor.raised) {
    const flip = r.fromBack === true;
    const minZ = flip ? -r.rect.maxZ : r.rect.minZ;
    const maxZ = flip ? -r.rect.minZ : r.rect.maxZ;
    const zz = flip ? -z : z;
    const side = r.sideRamp ?? 0;
    if (x < r.rect.minX - side || x > r.rect.maxX + side || zz > maxZ) continue;
    if (zz < minZ - r.ramp) continue;
    const tz = Math.min(1, Math.max(0, (zz - (minZ - r.ramp)) / r.ramp));
    let tx = 1;
    if (side > 0 && x < r.rect.minX) tx = (x - (r.rect.minX - side)) / side;
    else if (side > 0 && x > r.rect.maxX) tx = (r.rect.maxX + side - x) / side;
    const base = r.base ?? 0;
    h = Math.max(h, base + (r.height - base) * Math.min(tz, Math.min(1, Math.max(0, tx))));
  }
  return h;
}
