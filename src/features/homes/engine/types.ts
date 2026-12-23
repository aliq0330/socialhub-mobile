/**
 * The home document: everything that makes a home, as plain data (docs/HOMES.md). Saved as JSON, so keys are short and optional parts are left out.
 *
 * Space: metres. `x` right, `z` towards the viewer (the axes of three.js seen from above), heights upwards from the ground of the plot. The plot's middle is 0, 0.
 * Levels count from 0 (ground floor). Ids are short random strings, unique within the document.
 */
export const DOC_VERSION = 1;

export type Id = string;
export type Pt = readonly [number, number];

/** What a part is made of: a surface or finish (`finishes.ts`) and a colour laid over it (white = its own colour). */
export interface Finish {
  s: string;
  c: string;
}

/** `wall` and `glass` close rooms; the others stand alone (garden walls, fences, railings, hedges). */
export type WallKind = 'wall' | 'glass' | 'low' | 'fence' | 'rail' | 'hedge';

export interface Wall {
  id: Id;
  /** Level it stands on. */
  l: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Thickness. */
  t: number;
  /** Height; 0 = as high as the level. */
  h: number;
  k: WallKind;
  /** Finish of side A (left of a -> b when x is right and z is up on paper) and of side B. */
  fa: Finish;
  fb: Finish;
}

export interface Opening {
  id: Id;
  /** The wall it is cut into. */
  w: Id;
  /** Distance of its middle from the wall's point a. */
  at: number;
  /** Kind (`openings.ts`). */
  k: string;
  sw: number;
  sh: number;
  /** Height of the lower edge above the floor. */
  y: number;
  f: Finish;
  /** 0..3: hinge on the other side (1) and opening to the other side (2). */
  flip?: number;
}

export type RoomUse = 'room' | 'living' | 'kitchen' | 'dining' | 'bedroom' | 'bathroom' | 'office' | 'gaming' | 'cinema' | 'kids' | 'hall' | 'garage' | 'gym' | 'storage' | 'laundry';

/** What the owner said about a room. The rooms themselves come from the walls; this one belongs to the room its point lies in. */
export interface RoomInfo {
  id: Id;
  l: number;
  x: number;
  z: number;
  use: RoomUse;
  floor: Finish;
  ceil: Finish;
}

export type AreaKind = 'terrace' | 'path' | 'pool' | 'lawn' | 'bed' | 'drive';

/** Ground outside or a balcony: any outline. Areas of an upper level are balconies and carry a railing (`rail`). */
export interface Area {
  id: Id;
  l: number;
  k: AreaKind;
  pts: Pt[];
  f: Finish;
  rail?: 'glass' | 'bars' | 'none';
}

/** A straight flight up to the next level. `r` quarter turns: 0 climbs towards -z. (x, z) is the middle of its footprint. */
export interface Stair {
  id: Id;
  l: number;
  x: number;
  z: number;
  r: number;
  w: number;
  k: 'closed' | 'floating';
  f: Finish;
  rail: 'glass' | 'bars' | 'none';
}

export type RoofKind = 'gable' | 'hip' | 'shed' | 'pyramid';

/** A pitched roof over a rectangle of level `l`; every room without one gets a flat roof by itself. */
export interface Roof {
  id: Id;
  l: number;
  x: number;
  z: number;
  w: number;
  d: number;
  k: RoofKind;
  /** Slope in degrees. */
  p: number;
  /** Overhang. */
  o: number;
  /** Quarter turns; the ridge runs along x at 0. */
  r: number;
  f: Finish;
}

export interface Item {
  id: Id;
  /** Catalogue key. */
  k: string;
  l: number;
  x: number;
  /** Height above the level's floor (of its foot; of its fixing on walls and ceilings). */
  y: number;
  z: number;
  /** Degrees, anticlockwise seen from above. */
  r: number;
  /** Size, 1 = as made. */
  s: number;
  /** Finishes that differ from the catalogue's. */
  m?: Record<string, Finish>;
  /** Switched on, open, playing. Left out = as the catalogue starts it. */
  on?: boolean;
}

export type Sky = 'clear' | 'soft' | 'overcast';

export interface Env {
  /** 0..24, or -1 for the time of day of the viewer. */
  hour: number;
  sky: Sky;
  /** Turns the house against the sun, degrees. */
  north: number;
}

export interface HomeDoc {
  v: number;
  plot: { w: number; d: number; f: Finish };
  /** Height of the ground floor above the ground (foundation). */
  base: number;
  /** Clear height of every level. */
  levels: number[];
  /** Edges of the slabs, foundation, flat roofs; overhang and rim of the flat roof. */
  shell: { edge: Finish; top: Finish; over: number; rim: number };
  walls: Wall[];
  openings: Opening[];
  rooms: RoomInfo[];
  areas: Area[];
  stairs: Stair[];
  roofs: Roof[];
  items: Item[];
  env: Env;
}

/** Thickness of the slab between two levels. */
export const SLAB = 0.25;

export function elevation(doc: Pick<HomeDoc, 'base' | 'levels'>, level: number): number {
  let y = doc.base;
  for (let i = 0; i < level; i++) y += (doc.levels[i] ?? 2.8) + SLAB;
  return y;
}

export type Part = 'walls' | 'openings' | 'rooms' | 'areas' | 'stairs' | 'roofs' | 'items';
export const PARTS: readonly Part[] = ['walls', 'openings', 'rooms', 'areas', 'stairs', 'roofs', 'items'];

export const LIMITS = {
  plotMin: 10,
  plotMax: 60,
  levels: 4,
  levelMin: 2.3,
  levelMax: 5,
  walls: 260,
  openings: 160,
  rooms: 80,
  areas: 60,
  areaPoints: 24,
  stairs: 8,
  roofs: 16,
  items: 420,
  baseMax: 1.2,
} as const;

export function newId(random: () => number = Math.random): Id {
  let s = '';
  for (let i = 0; i < 8; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(random() * 36)];
  return s;
}
