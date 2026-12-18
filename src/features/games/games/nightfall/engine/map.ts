/**
 * NIGHTFALL map data: "Abandoned Industrial District" (the first and, for now, only map). Pure data + small queries.
 *
 * The SAME boxes are the collision of the server, the prediction of the phone and the walls the renderer draws, so what a player sees
 * is what stops them (no invisible walls: the edge of the map is closed by visible buildings and brick walls). Props (wrecks,
 * barriers, ...) collide with the bounding box of their own model (`PROP_BOUNDS`, copied from assets/nightfall/models/props/props.json
 * and checked by a test), turned only in quarter turns so the box stays exact.
 *
 * Coordinates: metres, +Y up, x -64..64 (west..east), z -52..52 (north..south). Defenders start north, attackers south.
 * Docs: docs/NIGHTFALL.md §3.
 */
export type SurfaceId = 'asphalt' | 'concrete' | 'panel' | 'brick' | 'sheet' | 'painted' | 'plate' | 'rust' | 'wood' | 'tiles' | 'glass' | 'container_red' | 'container_blue' | 'container_green' | 'container_grey';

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

export type PropId =
  | 'car_wreck' | 'apc_wreck' | 'barrier' | 'barrier_small' | 'sandbags' | 'sandbags_small' | 'street_light' | 'pallet' | 'pallet_broken'
  | 'water_tower' | 'pipes' | 'dumpster' | 'tires' | 'debris' | 'barrel' | 'cone' | 'fence' | 'boxes' | 'crate' | 'gas_tank';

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
interface Builder {
  boxes: Box[];
  props: PropPlacement[];
  lights: LightDef[];
  covered: Rect[];
  facades: MapDef['facades'];
  glass: number;
}

function box(b: Builder, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, s: SurfaceId, tag: BoxTag): number {
  b.boxes.push({ min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)], s, tag });
  return b.boxes.length - 1;
}

/** A closed building that only forms the street: one solid block with a facade. */
function block(b: Builder, x0: number, z0: number, x1: number, z1: number, h: number, s: SurfaceId, windows: 'office' | 'factory' | 'none'): void {
  const i = box(b, x0, 0, z0, x1, h, z1, s, 'block');
  b.facades.push({ box: i, windows, seed: b.facades.length * 7 + 3 });
}

interface Opening {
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
function wall(b: Builder, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, t: number, s: SurfaceId, openings: Opening[] = []): void {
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

function container(b: Builder, x: number, z: number, along: 'x' | 'z', long: boolean, y: number, color: SurfaceId): void {
  const l = long ? 12.2 : 6.06;
  const w = 2.44;
  const h = 2.6;
  if (along === 'x') box(b, x - l / 2, y, z - w / 2, x + l / 2, y + h, z + w / 2, color, 'container');
  else box(b, x - w / 2, y, z - l / 2, x + w / 2, y + h, z + l / 2, color, 'container');
}

function prop(b: Builder, id: PropId, x: number, z: number, q = 0, solid = true, y = 0): void {
  b.props.push({ id, x, y, z, q, solid });
}

function light(b: Builder, kind: LightDef['kind'], x: number, y: number, z: number, color: number, intensity: number, range: number, flicker: 0 | 1 | 2 = 0): void {
  b.lights.push({ x, y, z, color, intensity, range, flicker, kind });
}

// ------------------------------------------------------------------ the district
function buildIndustrialDistrict(): MapDef {
  const b: Builder = { boxes: [], props: [], lights: [], covered: [], facades: [], glass: 0 };
  const X0 = -64;
  const X1 = 64;
  const Z0 = -52;
  const Z1 = 52;

  // Ground: a 4 m slab everywhere except the underpass trench (x 6..36, z 2..7), whose walls are the slab's sides.
  box(b, X0, -4, Z0, X1, 0, 2, 'asphalt', 'ground');
  box(b, X0, -4, 7, X1, 0, Z1, 'asphalt', 'ground');
  box(b, X0, -4, 2, 6, 0, 7, 'asphalt', 'ground');
  box(b, 36, -4, 2, X1, 0, 7, 'asphalt', 'ground');
  box(b, 6, -5, 2, 36, -3, 7, 'concrete', 'floor');
  // Stairs down from mid (going east) and up into the B halls; steps are solid from the trench floor.
  for (let i = 0; i < 8; i++) box(b, 6 + i * 0.75, -3.2, 2, 6 + (i + 1) * 0.75, -0.375 * (i + 1) + 0, 7, 'concrete', 'stair');
  for (let i = 0; i < 8; i++) box(b, 30 + i * 0.75, -3.2, 2, 30 + (i + 1) * 0.75, -3 + 0.375 * (i + 1), 7, 'concrete', 'stair');
  b.covered.push({ x0: 12, z0: 2, x1: 30, z1: 7 });
  // Tunnel lights (broken one flickers).
  light(b, 'wall', 16, -1.2, 2.3, 0xffd9a0, 1.6, 9);
  light(b, 'wall', 25, -1.2, 6.7, 0xffd9a0, 1.6, 9, 1);

  // Perimeter: brick walls closing the yards (visible, 7 m).
  wall(b, X0, Z0, X1, Z0, 0, 7, 1, 'brick');
  wall(b, X0, Z1, X1, Z1, 0, 7, 1, 'brick');
  wall(b, X0, Z0, X0, Z1, 0, 7, 1, 'brick');
  wall(b, X1, Z0, X1, Z1, 0, 7, 1, 'brick');

  // ---- North: defender yard (x -22..22, z -52..-34), A yard (x -64..-28, z -52..-20), B warehouse (x 28..64, z -52..-18).
  block(b, -28, -52, -22, -38, 6, 'panel', 'office'); // guard house between A yard and defender yard
  block(b, -22, -34, -12, -20, 8, 'brick', 'factory'); // transformer station
  block(b, 12, -34, 22, -18, 9, 'sheet', 'factory'); // east of mid north end
  block(b, 22, -52, 28, -36, 10, 'brick', 'factory');
  block(b, 22, -30, 28, -18, 10, 'brick', 'factory');

  // ---- B warehouse: walls with a west door (from the defender side) and the main south door (from the B halls).
  const WH = 9;
  wall(b, 28, -52, 64, -52, 0, WH, 0.4, 'sheet');
  wall(b, 28, -18, 64, -18, 0, WH, 0.4, 'sheet', [
    { from: 4, to: 12, y0: 0, y1: 5 },
    { from: 18, to: 24, y0: 5.5, y1: 7.5, glass: true },
  ]);
  wall(b, 28, -52, 28, -18, 0, WH, 0.4, 'sheet', [
    { from: 17, to: 21, y0: 0, y1: 3.2 },
    { from: 6, to: 12, y0: 5.5, y1: 7.5, glass: true },
  ]);
  box(b, 28, WH, -52, 64, WH + 0.4, -18, 'sheet', 'roof');
  b.covered.push({ x0: 28, z0: -52, x1: 64, z1: -18 });
  // Catwalk platform along the east wall with stairs from the south; low rail on its open side.
  box(b, 57, 3.3, -50, 63.6, 3.6, -30, 'plate', 'floor');
  for (let i = 0; i < 12; i++) box(b, 57, 0, -20.4 - 0.8 * (i + 1), 60, 0.3 * (i + 1), -20.4 - 0.8 * i, 'plate', 'stair');
  box(b, 56.9, 3.6, -50, 57.1, 4.6, -33, 'plate', 'rail');
  // Pillars holding the catwalk.
  for (const z of [-48, -40, -32]) box(b, 56.8, 0, z - 0.2, 57.2, 3.3, z + 0.2, 'plate', 'wall');
  // Site B cover: containers, crates and machinery inside the warehouse.
  container(b, 34, -45, 'x', false, 0, 'container_blue');
  container(b, 34, -45, 'x', false, 2.6, 'container_grey');
  container(b, 50, -24.5, 'x', true, 0, 'container_red');
  container(b, 44, -47.5, 'z', false, 0, 'container_green');
  box(b, 40, 0, -36, 42.2, 1.1, -33.8, 'wood', 'cover');
  box(b, 40.3, 1.1, -35.7, 41.9, 2.2, -34.1, 'wood', 'cover');
  box(b, 47, 0, -33, 49.4, 1.6, -31, 'plate', 'cover');
  prop(b, 'crate', 31, -28);
  prop(b, 'crate', 31, -26.8);
  prop(b, 'crate', 31, -27.4, 0, true, 1.1);
  prop(b, 'pallet', 38, -21);
  prop(b, 'barrel', 52.5, -33);
  prop(b, 'barrel', 53.3, -33.4);
  prop(b, 'gas_tank', 61.5, -20);
  prop(b, 'boxes', 30.5, -38, 1);
  prop(b, 'pipes', 46, -40, 1);
  light(b, 'hanging', 37, 7.6, -40, 0xffe2b0, 2.4, 16);
  light(b, 'hanging', 50, 7.6, -40, 0xffe2b0, 2.2, 16, 1);
  light(b, 'hanging', 44, 7.6, -26, 0xffe2b0, 2.0, 14);
  light(b, 'wall', 30, 2.8, -33, 0xffb070, 1.2, 8, 2);

  // ---- A yard: containers stacked into a maze, the water tower, sandbag nests, an abandoned APC.
  container(b, -40, -47.5, 'x', true, 0, 'container_red');
  container(b, -40, -47.5, 'x', false, 2.6, 'container_grey');
  container(b, -56, -36, 'z', true, 0, 'container_blue');
  container(b, -56, -36, 'z', false, 2.6, 'container_green');
  container(b, -33, -30, 'z', false, 0, 'container_grey');
  container(b, -46, -25, 'x', false, 0, 'container_green');
  box(b, -45, 0, -39, -42.6, 1.1, -36.6, 'wood', 'cover');
  box(b, -44.7, 1.1, -38.7, -42.9, 2.2, -36.9, 'wood', 'cover');
  prop(b, 'water_tower', -59, -47);
  prop(b, 'apc_wreck', -50, -31, 1);
  prop(b, 'sandbags', -38.5, -33, 0);
  prop(b, 'sandbags_small', -36, -40.5, 1);
  prop(b, 'barrel', -31, -44);
  prop(b, 'barrel', -31.8, -44.6);
  prop(b, 'pallet_broken', -35, -22);
  prop(b, 'tires', -60.5, -27);
  prop(b, 'street_light', -30, -38);
  prop(b, 'street_light', -60, -22);
  light(b, 'flood', -30, 5, -38, 0xcfe0ff, 3.2, 22, 1);
  light(b, 'street', -60, 5, -22, 0xffc27a, 2.4, 16);
  light(b, 'fire', -50, 0.8, -28.5, 0xff7a30, 1.6, 7, 2);

  // ---- Defender yard: a few barriers and a dumpster, street lights.
  prop(b, 'barrier', -6, -38);
  prop(b, 'barrier', 7, -36.5, 1);
  prop(b, 'dumpster', 16, -46, 1);
  prop(b, 'debris', -16, -44);
  prop(b, 'street_light', -12, -40);
  prop(b, 'street_light', 12, -40);
  light(b, 'street', -12, 5, -40, 0xffc27a, 2.6, 18);
  light(b, 'street', 12, 5, -40, 0xffc27a, 2.6, 18, 1);

  // ---- Middle band.
  block(b, -54, -16, -30, 30, 12, 'brick', 'factory'); // west factory hall (closed): A long runs west of it
  block(b, -30, -6, -12, 30, 9, 'panel', 'office'); // south-west offices
  block(b, 12, -18, 30, 30, 11, 'sheet', 'factory'); // east block; the underpass runs under it
  block(b, 42, -18, 64, 38, 10, 'brick', 'factory'); // far east block beside the B halls

  // Control room (A short): two floors, stairs inside, upper windows over mid.
  const CR = { x0: -30, z0: -20, x1: -12, z1: -6 };
  const T = 0.3;
  wall(b, CR.x0, CR.z0, CR.x1, CR.z0, 0, 3.3, T, 'concrete', [{ from: 6, to: 8.4, y0: 0, y1: 2.4 }]); // north, door to A
  wall(b, CR.x0, CR.z0, CR.x1, CR.z0, 3.6, 7, T, 'concrete', [{ from: 10, to: 15, y0: 4.6, y1: 6.2, glass: true }]);
  wall(b, CR.x1, CR.z0, CR.x1, CR.z1, 0, 3.3, T, 'concrete', [{ from: 6, to: 8.2, y0: 0, y1: 2.4 }]); // east, door to mid
  wall(b, CR.x1, CR.z0, CR.x1, CR.z1, 3.6, 7, T, 'concrete', [{ from: 1.5, to: 5.5, y0: 4.6, y1: 6.2, glass: true }, { from: 9, to: 12.5, y0: 4.6, y1: 6.2, glass: true }]);
  wall(b, CR.x0, CR.z1, CR.x1, CR.z1, 0, 7, T, 'concrete');
  wall(b, CR.x0, CR.z0, CR.x0, CR.z1, 0, 7, T, 'concrete');
  // Upper floor slab with the stair opening (stairs run west along z -9..-7, from x -16.6 up to x -26.2).
  box(b, CR.x0, 3.3, CR.z0, CR.x1, 3.6, -9.6, 'concrete', 'floor');
  box(b, CR.x0, 3.3, -9.6, -26.2, 3.6, CR.z1, 'concrete', 'floor');
  for (let i = 0; i < 12; i++) box(b, -16.6 - 0.8 * (i + 1), 0, -9.4, -16.6 - 0.8 * i, 0.3 * (i + 1), -6.15, 'concrete', 'stair');
  box(b, CR.x0, 7, CR.z0, CR.x1, 7.3, CR.z1, 'concrete', 'roof');
  b.covered.push({ x0: CR.x0, z0: CR.z0, x1: CR.x1, z1: CR.z1 });
  box(b, -27, 0, -18.5, -24, 0.9, -17.7, 'plate', 'cover'); // control desk
  box(b, -20, 3.6, -18.8, -14.5, 4.5, -18, 'plate', 'cover'); // upper desk by the window
  light(b, 'hanging', -21, 3, -13, 0xbfd4ff, 1.4, 9, 1);
  light(b, 'hanging', -21, 6.6, -13, 0xbfd4ff, 1.2, 9);

  // Mid street: car wrecks, barriers, street lights; a railing around the underpass stairwell.
  prop(b, 'car_wreck', -6, -22, 0);
  prop(b, 'car_wreck', 5, 14, 1);
  prop(b, 'barrier', 0, -8, 0);
  prop(b, 'barrier_small', -8, 6, 1);
  prop(b, 'cone', 3, -14);
  prop(b, 'cone', 4, -13.2);
  prop(b, 'barrel', -10.5, -2);
  prop(b, 'street_light', -11, -26);
  prop(b, 'street_light', 11, -4);
  prop(b, 'street_light', -11, 18);
  box(b, 5.8, 0, 1.8, 12, 1, 2, 'plate', 'rail');
  box(b, 5.8, 0, 7, 12, 1, 7.2, 'plate', 'rail');
  light(b, 'street', -11, 5, -26, 0xffc27a, 2.6, 18);
  light(b, 'street', 11, 5, -4, 0xffc27a, 2.4, 18, 1);
  light(b, 'street', -11, 5, 18, 0xffc27a, 2.6, 18);

  // A long alley (x -64..-54): dumpsters, fence pieces, debris.
  prop(b, 'dumpster', -61.5, 8, 1);
  prop(b, 'pallet', -57, 14);
  prop(b, 'tires', -56.5, -6);
  prop(b, 'fence', -59, 22, 0, true);
  prop(b, 'boxes', -62.5, -12, 1);
  prop(b, 'street_light', -63, 2);
  light(b, 'wall', -63, 4, 2, 0xffc27a, 2.0, 14, 1);
  light(b, 'wall', -55, 3.5, 25, 0xff9c5a, 1.4, 10, 2);

  // B halls (x 30..42): covered corridor with pillars, from the south street to the warehouse door.
  box(b, 30, 5, -12, 42, 5.3, 22, 'sheet', 'roof');
  b.covered.push({ x0: 30, z0: -12, x1: 42, z1: 22 });
  for (const z of [-10, -2, 10, 20]) {
    box(b, 30, 0, z - 0.3, 30.6, 5, z + 0.3, 'concrete', 'wall');
    box(b, 41.4, 0, z - 0.3, 42, 5, z + 0.3, 'concrete', 'wall');
  }
  box(b, 30, 0, -12.3, 30.6, 5, -12, 'concrete', 'wall');
  prop(b, 'pallet', 39, -6);
  prop(b, 'crate', 32, 14);
  prop(b, 'crate', 33.1, 14);
  prop(b, 'sandbags', 38.5, 12, 1);
  light(b, 'hanging', 36, 4.6, -6, 0xffe2b0, 1.6, 10, 1);
  light(b, 'hanging', 36, 4.6, 14, 0xffe2b0, 1.6, 10);

  // ---- South: street (z 30..38) and the attacker yard (x -16..16, z 38..52).
  block(b, -64, 38, -16, 52, 8, 'brick', 'office');
  block(b, 16, 38, 42, 52, 9, 'panel', 'office');
  block(b, 42, 38, 64, 52, 9, 'brick', 'factory');
  prop(b, 'car_wreck', -38, 34, 1);
  prop(b, 'sandbags', -20, 33, 0);
  prop(b, 'apc_wreck', 24, 34, 1);
  prop(b, 'barrier', 8, 31, 0);
  prop(b, 'cone', -30, 36.5);
  prop(b, 'pallet_broken', -47, 32);
  prop(b, 'street_light', -28, 37.5);
  prop(b, 'street_light', 0, 37.5);
  prop(b, 'street_light', 28, 31);
  prop(b, 'barrier', -6, 44, 1);
  prop(b, 'barrier', 9, 42);
  prop(b, 'dumpster', -13.5, 48);
  light(b, 'street', -28, 5, 37.5, 0xffc27a, 2.6, 18);
  light(b, 'street', 0, 5, 37.5, 0xffc27a, 2.6, 18);
  light(b, 'street', 28, 5, 31, 0xffc27a, 2.6, 18, 1);
  light(b, 'flood', 0, 6, 50.5, 0xcfe0ff, 2.6, 20);

  return {
    id: 'industrial',
    bounds: { x0: X0, z0: Z0, x1: X1, z1: Z1 },
    boxes: b.boxes,
    props: b.props,
    lights: b.lights,
    puddles: [
      { x: -4, z: -28, rx: 2.4, rz: 1.4 },
      { x: 6, z: -2, rx: 1.6, rz: 2.8 },
      { x: -5, z: 20, rx: 3.0, rz: 1.6 },
      { x: -44, z: 33, rx: 2.6, rz: 1.2 },
      { x: 14, z: 33.5, rx: 3.4, rz: 1.5 },
      { x: -58, z: -2, rx: 1.4, rz: 3.2 },
      { x: -59, z: 18, rx: 1.6, rz: 2.2 },
      { x: -44, z: -31, rx: 2.0, rz: 1.5 },
      { x: -36, z: -44, rx: 1.8, rz: 1.2 },
      { x: 2, z: -44, rx: 3.2, rz: 1.8 },
      { x: 18, z: -42, rx: 1.6, rz: 1.1 },
      { x: 2, z: 46, rx: 2.6, rz: 1.4 },
      { x: 36, z: 27, rx: 2.0, rz: 1.4 },
    ],
    sites: [
      { id: 'A', x0: -52, z0: -44, x1: -38, z1: -30, label: { x: -45, z: -37 } },
      { id: 'B', x0: 36, z0: -42, x1: 50, z1: -28, label: { x: 43, z: -36 } },
    ],
    spawns: {
      defenders: [
        { x: -6, z: -47, yaw: Math.PI },
        { x: -2, z: -47, yaw: Math.PI },
        { x: 2, z: -47, yaw: Math.PI },
        { x: 6, z: -47, yaw: Math.PI },
        { x: 0, z: -43, yaw: Math.PI },
        { x: -8, z: -43, yaw: Math.PI },
        { x: 8, z: -43, yaw: Math.PI },
        { x: -4, z: -43, yaw: Math.PI },
        { x: 4, z: -43, yaw: Math.PI },
        { x: -10, z: -47, yaw: Math.PI },
      ],
      attackers: [
        { x: -6, z: 47, yaw: 0 },
        { x: -2, z: 47, yaw: 0 },
        { x: 2, z: 47, yaw: 0 },
        { x: 6, z: 47, yaw: 0 },
        { x: 0, z: 42.5, yaw: 0 },
        { x: -8, z: 42.5, yaw: 0 },
        { x: 8, z: 46, yaw: 0 },
        { x: -4, z: 42.5, yaw: 0 },
        { x: 4, z: 42.5, yaw: 0 },
        { x: -10, z: 47, yaw: 0 },
      ],
    },
    buyZones: {
      defenders: { x0: -22, z0: -52, x1: 22, z1: -36 },
      attackers: { x0: -16, z0: 38, x1: 16, z1: 52 },
    },
    covered: b.covered,
    facades: b.facades,
    glassCount: b.glass,
    overview: { x: 0, y: 30, z: 20 },
  };
}

export const INDUSTRIAL_DISTRICT: MapDef = buildIndustrialDistrict();
export const MAPS: Record<string, MapDef> = { industrial: INDUSTRIAL_DISTRICT };

/** Every box that blocks movement: map boxes plus solid props. Built once per map. */
export function collisionBoxes(map: MapDef): Box[] {
  const out = [...map.boxes];
  map.props.forEach((p, i) => {
    if (!p.solid) return;
    const b = propBox(p);
    out.push({ min: b.min, max: b.max, s: 'concrete', tag: 'prop', prop: i });
  });
  return out;
}

export function inRect(r: Rect, x: number, z: number): boolean {
  return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
}

export function siteAt(map: MapDef, x: number, z: number, y: number): SiteId | null {
  if (y < -0.5 || y > 1.5) return null;
  for (const s of map.sites) if (inRect(s, x, z)) return s.id;
  return null;
}

export function isCovered(map: MapDef, x: number, z: number, y = 0): boolean {
  if (y < -0.5) return true;
  return map.covered.some((r) => inRect(r, x, z));
}
