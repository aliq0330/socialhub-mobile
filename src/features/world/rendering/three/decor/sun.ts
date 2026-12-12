/**
 * Painted shadows that agree with the sun. The renderer has no shadow maps (RULES K.1), so an outdoor venue paints a soft `blob` on the ground for each tall thing;
 * these helpers place that blob where the sun would throw it: away from the sun, longer for taller things and for a lower sun. Engine coordinates (x right, z north, y up).
 */

export type SunDir = readonly [number, number, number];

/** Scales a direction to length 1. */
export function unitSun(v: SunDir): SunDir {
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
}

/** How far (metres) the shadow of a point `height` metres up lands from its foot, and the heading (radians, 0 = +z, positive towards +x) it lands in. */
export function shadowReach(sun: SunDir, height: number): { length: number; heading: number } {
  const [sx, sy, sz] = unitSun(sun);
  const flat = Math.hypot(sx, sz);
  return { length: sy > 0.05 ? (height * flat) / sy : 0, heading: Math.atan2(-sx, -sz) };
}

/** A painted shadow (the arguments of the kit's `blob`): centre, radius, stretch along the heading, and the heading. */
export interface SunBlob {
  x: number;
  z: number;
  r: number;
  stretch: number;
  ry: number;
}

/**
 * The shadow of a crown (a palm's leaves, a parasol, a roof) of radius `r` held `height` metres above (x, z): the round blob moved away from the sun and drawn
 * slightly longer along the way the light runs.
 */
export function crownShadow(sun: SunDir, x: number, z: number, r: number, height: number): SunBlob {
  const { length, heading } = shadowReach(sun, height);
  return { x: x + Math.sin(heading) * length, z: z + Math.cos(heading) * length, r, stretch: 1 + Math.min(0.6, length / (8 * r)), ry: heading };
}

/** The shadow of a post or trunk of half-width `w` and `height`: a thin streak from its foot to where its top's shadow lands. */
export function postShadow(sun: SunDir, x: number, z: number, w: number, height: number): SunBlob {
  const { length, heading } = shadowReach(sun, height);
  const half = Math.max(w, length / 2);
  return { x: x + Math.sin(heading) * (length / 2), z: z + Math.cos(heading) * (length / 2), r: w, stretch: half / w, ry: heading };
}
