/**
 * What a venue's GLB carries besides its building: where the furniture stands, how each piece is lit, the moving light effects and what the camera must not pass.
 * Written by tools/venues/scenes/*.py; everything is in three.js axes (y up, engine z is -z here) and metres.
 */
export interface PropBatch {
  /** Id of the model in assets/venues/models. */
  m: string;
  /** Six numbers per piece: x, y, z, turn about the vertical axis, size factor, tilt about its own x axis. */
  i: number[];
  /** Base64: 18 bytes per piece, the light arriving from +x -x +y -y +z -z (square root of colour / range). */
  l: string;
  /** Moves in the wind. */
  w?: 1;
  /** Hangs into the room (a lamp): it dissolves where it would stand between the camera and the player. */
  h?: 1;
  /** Where the light of this batch's corners begins in light.bin (counted in corners): piece after piece, every corner of the full mesh. Without it `l` is all there is. */
  v?: number;
}

export type EffectKind = 'beam' | 'screen' | 'glow' | 'water' | 'flame' | 'string' | 'spin' | 'laser' | 'flag' | 'floor' | 'jet' | 'stairs' | 'aura' | 'steam' | 'shaft' | 'motes' | 'clock';

export interface Effect {
  k: EffectKind;
  /** Position. */
  p: [number, number, number];
  /** Size: width, height, depth or radius, as each kind needs. */
  s: [number, number, number];
  /** Turn about the vertical axis (three.js, front along +z) and tilt. */
  r?: [number, number];
  c?: [number, number, number];
  c2?: [number, number, number];
  /** Variant and phase. */
  v?: number;
  t?: number;
}

/** Box the camera's line of sight must not pass: minX, maxX, minY, maxY, minZ, maxZ. */
export type Occluder = [number, number, number, number, number, number];

export interface LightGrid {
  /** Corner (smallest three.js x and z) and size of the cells. */
  x: number;
  z: number;
  stepx: number;
  stepz: number;
  nx: number;
  nz: number;
  /** Base64: 18 bytes per cell, as in PropBatch. */
  l: string;
}

export interface VenueSceneData {
  id: string;
  /** Inside of the room: minX, maxX, minY, maxY, minZ, maxZ (an open-air venue has a high ceiling here). */
  room: Occluder;
  /** The view from the middle of the room that polished things reflect. */
  env: { at: [number, number, number]; range: number; box: Occluder; strength: number };
  /** Brightest value a light map (and the light bytes) can hold. */
  range: number;
  exposure: number;
  /** The venue has light.bin (light on every corner of the furniture) and dir.jpg (where the light on the building comes from). */
  fine?: 1;
  props: PropBatch[];
  fx: Effect[];
  occ: Occluder[];
  grid: LightGrid;
  /** Sky picture behind the windows or over an open-air venue: turn, brightness. */
  sky: { name: string; band: [number, number]; turn: number; gain: number; tint?: [number, number, number] } | null;
  fog: { color: [number, number, number]; near: number; far: number } | null;
}
