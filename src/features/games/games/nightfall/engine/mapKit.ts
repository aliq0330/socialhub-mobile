import { BAZAAR_PROPS } from './maps/bazaar.props.ts';
import { GLACIER_PROPS } from './maps/glacier.props.ts';

/**
 * What a NIGHTFALL map is made of, and the small tools its file is written with (`maps/*.ts`). Pure data.
 *
 * The SAME boxes are the collision of the server, the prediction of the phone and the walls the renderer draws, so what a player sees
 * is what stops them (no invisible walls: the edge of a map is closed by visible buildings and walls). Props (wrecks, barriers, ...)
 * collide with the bounding box of their own model (`PROP_BOUNDS`, checked against the props.json files by a test), turned only in
 * quarter turns so the box stays exact.
 *
 * Coordinates: metres, +Y up, +x east, +z south. Defenders start in the north, attackers in the south. Docs: docs/NIGHTFALL.md §3.
 */
export type SurfaceId = 'asphalt' | 'concrete' | 'panel' | 'brick' | 'sheet' | 'painted' | 'plate' | 'rust' | 'wood' | 'tiles' | 'glass' | 'container_red' | 'container_blue' | 'container_green' | 'container_grey'
  // Desert bazaar
  | 'sand' | 'cobble' | 'plaster_sand' | 'plaster_white' | 'plaster_ochre' | 'plaster_rose' | 'plaster_blue' | 'worn' | 'sandstone' | 'bricks'
  // Glacier base
  | 'cloth' | 'snow' | 'track' | 'profile_white' | 'profile_orange' | 'profile_blue' | 'profile_dark' | 'rock' | 'ice';

export type BoxTag = 'ground' | 'wall' | 'floor' | 'roof' | 'stair' | 'cover' | 'block' | 'glass' | 'prop' | 'rail' | 'container';

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
  s: SurfaceId;
  tag: BoxTag;
  /** Index into `MapDef.props` when the box is a prop's collision. */
  prop?: number;
  /** Breakable window id (bullets pass through and break it; it still blocks movement). */
  glass?: number;
}

type DistrictPropId =
  | 'car_wreck' | 'apc_wreck' | 'barrier' | 'barrier_small' | 'sandbags' | 'sandbags_small' | 'street_light' | 'pallet' | 'pallet_broken'
  | 'water_tower' | 'pipes' | 'dumpster' | 'tires' | 'debris' | 'barrel' | 'cone' | 'fence' | 'boxes' | 'crate' | 'gas_tank';
export type PropId = DistrictPropId | keyof typeof BAZAAR_PROPS | keyof typeof GLACIER_PROPS;

export interface PropPlacement {
  id: PropId;
  x: number;
  y: number;
  z: number;
  /** Quarter turns around +Y (0..3). */
  q: number;
  /** Props that are only decoration (papers, small debris) do not collide. */
  solid: boolean;
}

export interface LightDef {
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  range: number;
  /** 0 steady, 1 flickering (broken industrial lamp), 2 sparking (electrical fault). */
  flicker: 0 | 1 | 2;
  kind: 'street' | 'flood' | 'hanging' | 'wall' | 'fire';
}

export interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface SpawnPoint {
  x: number;
  z: number;
  yaw: number;
}

export type Team = 'attackers' | 'defenders';
export type SiteId = 'A' | 'B';

export interface SiteDef extends Rect {
  id: SiteId;
  /** Where the site letter is painted. */
  label: { x: number; z: number };
}

export interface MapDef {
  id: string;
  bounds: Rect;
  boxes: Box[];
  props: PropPlacement[];
  lights: LightDef[];
  puddles: { x: number; z: number; rx: number; rz: number }[];
  sites: SiteDef[];
  spawns: Record<Team, SpawnPoint[]>;
  buyZones: Record<Team, Rect>;
  /** Roofed areas: no rain, no puddles, dry footsteps. */
  covered: Rect[];
  /** Closed buildings drawn with lit/broken windows (their collision is a `block` box). */
  facades: { box: number; windows: 'office' | 'factory' | 'none'; seed: number }[];
  glassCount: number;
  /** Direction to the sun (unit length); without one it is evening and the moon shines (`MOON_DIR`). */
  sun?: readonly [number, number, number];
  /** Cloth over the street, out of everybody's reach: it only throws shade. */
  shades?: { min: [number, number, number]; max: [number, number, number] }[];
  /** Fallback spawn for the death camera and spectators. */
  overview: { x: number; y: number; z: number };
}

/** Model bounds (metres, after build_models.mjs): min/max with the origin at the base centre. Test: matches props.json. */
export const PROP_BOUNDS: Record<PropId, { min: [number, number, number]; max: [number, number, number] }> = {
  car_wreck: { min: [-1.06, 0, -2.2], max: [1.06, 1.41, 2.2] },
  apc_wreck: { min: [-2.08, 0, -2.2], max: [2.08, 3.77, 2.2] },
  barrier: { min: [-1.5, 0, -0.26], max: [1.5, 2.51, 0.26] },
  barrier_small: { min: [-0.8, 0, -0.28], max: [0.8, 0.53, 0.28] },
  sandbags: { min: [-1.6, 0, -0.44], max: [1.6, 1.22, 0.44] },
  sandbags_small: { min: [-0.8, 0, -0.3], max: [0.8, 0.65, 0.3] },
  street_light: { min: [-0.19, 0, -0.96], max: [0.19, 5.2, 0.96] },
  pallet: { min: [-0.6, 0, -0.52], max: [0.6, 0.14, 0.52] },
  pallet_broken: { min: [-0.6, 0, -0.52], max: [0.6, 0.18, 0.52] },
  water_tower: { min: [-1.38, 0, -2.0], max: [1.38, 6, 2.0] },
  pipes: { min: [-0.47, 0, -2], max: [0.47, 0.9, 2] },
  dumpster: { min: [-1, 0, -0.53], max: [1, 1.66, 0.53] },
  tires: { min: [-0.7, 0, -0.46], max: [0.7, 0.87, 0.46] },
  debris: { min: [-0.97, 0, -1.2], max: [0.97, 0.15, 1.2] },
  barrel: { min: [-0.36, 0, -0.36], max: [0.36, 0.95, 0.36] },
  cone: { min: [-0.35, 0, -0.35], max: [0.35, 0.66, 0.35] },
  fence: { min: [-1.5, 0, -0.05], max: [1.5, 2.43, 0.05] },
  boxes: { min: [-0.7, 0, -0.52], max: [0.7, 0.73, 0.52] },
  crate: { min: [-0.55, 0, -0.55], max: [0.55, 1.1, 0.55] },
  gas_tank: { min: [-0.43, 0, -0.43], max: [0.43, 1.2, 0.43] },
  ...BAZAAR_PROPS,
  ...GLACIER_PROPS,
};

/** Collision box of a placed prop (quarter turns swap x and z). */
export function propBox(p: PropPlacement): { min: [number, number, number]; max: [number, number, number] } {
  const b = PROP_BOUNDS[p.id];
  const swap = p.q % 2 === 1;
  const [x0, x1] = swap ? [b.min[2], b.max[2]] : [b.min[0], b.max[0]];
  const [z0, z1] = swap ? [b.min[0], b.max[0]] : [b.min[2], b.max[2]];
  return { min: [p.x + x0, p.y + b.min[1], p.z + z0], max: [p.x + x1, p.y + b.max[1], p.z + z1] };
}

// ------------------------------------------------------------------ builder helpers
export interface Builder {
  boxes: Box[];
  props: PropPlacement[];
  lights: LightDef[];
  covered: Rect[];
  facades: MapDef['facades'];
  glass: number;
  shades: NonNullable<MapDef['shades']>;
}

export const newBuilder = (): Builder => ({ boxes: [], props: [], lights: [], covered: [], facades: [], glass: 0, shades: [] });

export function box(b: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, s: SurfaceId, tag: BoxTag): number {
  b.boxes.push({ min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], s, tag });
  return b.boxes.length - 1;
}

/** A closed building that only forms the street: one solid block with a facade. */
export function block(b: Builder, x0: number, z0: number, x1: number, z1: number, h: number, s: SurfaceId, windows: 'office' | 'factory' | 'none'): void {
  const i = box(b, x0, 0, z0, x1, h, z1, s, 'block');
  b.facades.push({ box: i, windows, seed: b.facades.length * 7 + 3 });
}

export interface Opening {
  /** Distance along the wall from its start. */
  from: number;
  to: number;
  /** Bottom and top of the opening. */
  y0: number;
  y1: number;
  /** A breakable window fills the opening. */
  glass?: boolean;
}

/**
 * A straight wall from (x0,z0) to (x1,z1) (axis aligned), `t` thick, from y0 to y1, with openings (doors, windows). Pieces between and
 * around openings become separate boxes.
 */
export function wall(b: Builder, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, t: number, s: SurfaceId, openings: Opening[] = []): void {
  const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0);
  const start = alongX ? Math.min(x0, x1) : Math.min(z0, z1);
  const end = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  const c = alongX ? z0 : x0;
  const piece = (a: number, e: number, ya: number, yb: number, tag: BoxTag = 'wall', surf: SurfaceId = s) => {
    if (e - a < 0.01 || yb - ya < 0.01) return -1;
    return alongX ? box(b, start + a, ya, c - t / 2, start + e, yb, c + t / 2, surf, tag) : box(b, c - t / 2, ya, start + a, c + t / 2, yb, start + e, surf, tag);
  };
  const ops = [...openings].sort((p, q) => p.from - q.from);
  let cursor = 0;
  for (const o of ops) {
    piece(cursor, o.from, y0, y1);
    piece(o.from, o.to, y0, o.y0);
    piece(o.from, o.to, o.y1, y1);
    if (o.glass) {
      const gi = alongX
        ? box(b, start + o.from, o.y0, c - 0.03, start + o.to, o.y1, c + 0.03, 'glass', 'glass')
        : box(b, c - 0.03, o.y0, start + o.from, c + 0.03, o.y1, start + o.to, 'glass', 'glass');
      b.boxes[gi]!.glass = b.glass++;
    }
    cursor = o.to;
  }
  piece(cursor, end - start, y0, y1);
}

export function container(b: Builder, x: number, z: number, along: 'x' | 'z', long: boolean, y: number, color: SurfaceId): void {
  const l = long ? 12.2 : 6.06;
  const w = 2.44;
  const h = 2.6;
  if (along === 'x') box(b, x - l / 2, y, z - w / 2, x + l / 2, y + h, z + w / 2, color, 'container');
  else box(b, x - w / 2, y, z - l / 2, x + w / 2, y + h, z + l / 2, color, 'container');
}

export function prop(b: Builder, id: PropId, x: number, z: number, q = 0, solid = true, y = 0): void {
  b.props.push({ id, x, y, z, q, solid });
}

export function light(b: Builder, kind: LightDef['kind'], x: number, y: number, z: number, color: number, intensity: number, range: number, flicker: 0 | 1 | 2 = 0): void {
  b.lights.push({ x, y, z, color, intensity, range, flicker, kind });
}

/** `n` steps of 30 cm going up toward +x, -x, +z or -z from (x, z), solid down to `y0`. */
export function stairs(b: Builder, x: number, z: number, dir: 'x+' | 'x-' | 'z+' | 'z-', width: number, n: number, deep: number, s: SurfaceId, y0 = 0): void {
  const sign = dir.endsWith('+') ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = sign * deep * i;
    const c = sign * deep * (i + 1);
    if (dir.startsWith('x')) box(b, x + a, y0, z, x + c, y0 + 0.3 * (i + 1), z + width, s, 'stair');
    else box(b, x, y0, z + a, x + width, y0 + 0.3 * (i + 1), z + c, s, 'stair');
  }
}
