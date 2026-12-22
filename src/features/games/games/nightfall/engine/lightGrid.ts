import type { MapDef } from './map.ts';

/**
 * The grid of the baked light pictures (`tools/nightfall/bake_light.mts` writes them, `render/baked.ts` reads them): horizontal slices
 * through the map at these heights, one value every LIGHT_CELL metres, laid out in LIGHT_COLS columns. Pure, so the bake tool, the
 * renderer and the test share it.
 */
export const LIGHT_SLICES = [-2.2, 0.5, 2.2, 4.6, 8, 12.5];
export const LIGHT_CELL = 0.25;
export const LIGHT_COLS = 2;
/** The lamp picture stores sqrt(light / LIGHT_MAX), so dark places keep their steps. */
export const LIGHT_MAX = 6;

/** Direction toward the moon (unit length): the baked moon shadows, the real light and the disc in the sky all use it. */
export const MOON_DIR: readonly [number, number, number] = [-0.4915, 0.7213, -0.488];

/** Short text that changes when anything that throws light or shadow changes; stored next to the pictures. */
export function mapFingerprint(map: MapDef): string {
  const text = JSON.stringify([
    map.sun ?? MOON_DIR,
    LIGHT_SLICES,
    map.bounds,
    map.lights,
    map.puddles,
    map.boxes.map((b) => [b.min, b.max, b.glass === undefined, b.tag === 'rail']),
    map.props.map((p) => [p.id, p.x, p.y, p.z, p.q, p.solid]),
    ...(map.shades ? [map.shades] : []),
  ]);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
