import type { MapDef } from '../engine/map.ts';

/**
 * Which way the surface under a bullet hit faces. The server sends only the point; it lies on a face of one of the map's boxes, so the
 * nearest face answers (sparks fly off the wall, the hole lies flat on it). `out` = unit normal; false = nothing near (a prop).
 */
export function surfaceNormal(map: MapDef, x: number, y: number, z: number, out: [number, number, number]): boolean {
  const E = 0.06;
  let best = E;
  let found = false;
  for (const b of map.boxes) {
    if (x < b.min[0] - E || x > b.max[0] + E || y < b.min[1] - E || y > b.max[1] + E || z < b.min[2] - E || z > b.max[2] + E) continue;
    if (b.tag === 'glass' || b.tag === 'prop') continue;
    const p = [x, y, z];
    for (let a = 0; a < 3; a++) {
      const lo = Math.abs((p[a] as number) - (b.min[a] as number));
      const hi = Math.abs((p[a] as number) - (b.max[a] as number));
      const d = Math.min(lo, hi);
      if (d >= best) continue;
      best = d;
      found = true;
      out[0] = 0;
      out[1] = 0;
      out[2] = 0;
      out[a] = lo < hi ? -1 : 1;
    }
  }
  return found;
}
