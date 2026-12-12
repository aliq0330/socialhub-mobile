import type { RaisedArea } from '../../../engine/types.ts';

/**
 * Hand-placed decoration of one venue: pure data, in engine coordinates (x right, z forward, y up; metres).
 * It is drawn on top of what the layout already gives (outer walls, floor); the renderer merges the parts into a few meshes.
 */

/** Which piece of the room a part belongs to, so it can be hidden together with it. */
export type DecorGroup = 'static' | 'ceiling' | 'north' | 'south' | 'east' | 'west';

/**
 * What a solid part is made of, so a dressed venue's surface shader (`finish.ts`) can add grain, grout, weave and mottling in world space (no textures, no UVs).
 * A part with no `surface` is drawn in its plain vertex colour.
 */
export type SurfaceKind = 'wood' | 'tile' | 'plaster' | 'fabric' | 'brick';

export type DecorShape = 'box' | 'cyl' | 'sph' | 'torus' | 'disc' | 'heart' | 'shaft' | 'glow' | 'blob' | 'pad';

/**
 * The four soft shapes are not solid pieces but painted light: they carry an alpha and are drawn after everything else.
 * `blob` and `pad` darken the floor (a baked stand-in for shadows, the game has no shadow maps), `glow` and `shaft` brighten it (additive).
 * All four lie in engine coordinates like the rest; `color` is the tint, the last number of `size` is the strength (0..1).
 */
export const SOFT_SHAPES: readonly DecorShape[] = ['shaft', 'glow', 'blob', 'pad'];

export interface DecorPart {
  shape: DecorShape;
  /** Centre. */
  x: number;
  y: number;
  z: number;
  /**
   * box: [width, height, depth] · cyl: [radiusTop, radiusBottom, height] · sph: [radius] · torus: [ringRadius, tubeRadius, arc (default full circle)]
   * disc: [radius, arc (default full circle)] · heart: [scale]
   * blob (round shadow on the floor): [radius, strength, length-to-width (default 1, along the heading)] · pad (soft-edged rectangle): [width, depth, strength]
   * glow (soft light patch on the floor): [width, depth, strength] · shaft (a slanting beam of light): [width, drop, run, strength, opening (default 2.4)]:
   *   its top edge is at (x, y, z), it falls `drop` metres and travels `run` metres along the heading `ry` while it widens to the floor.
   *   `opening` is the height of the sheet where the beam starts: 2.4 m for a window, a few decimetres for a stage light.
   */
  size: number[];
  color: string;
  /** Heading about the vertical axis (0 = +z, positive turns towards +x). For discs and hearts: the direction the front faces. */
  ry?: number;
  /** Raw tilt about the x axis (radians): a flat ring is π/2, a disc lying face up is -π/2, a slope that rises towards +z is positive. */
  rx?: number;
  /** Raw tilt about the z axis (radians): a slab that rises towards +x is positive. */
  rz?: number;
  /** Not lit (glass, bulbs, neon): drawn in its own colour whatever the light. */
  unlit?: boolean;
  group?: DecorGroup;
  /** Material of a lit part; only drawn when the venue has a `finish`. */
  surface?: SurfaceKind;
  /** Moves in the wind (palms, grass, flags): drawn in one extra mesh whose vertices the GPU moves every frame. Only for lit parts. */
  sway?: DecorSway;
}

/**
 * The finish of a dressed hall: how its surfaces are shaded beyond a flat colour. Pure data; `finish.ts` turns it into one shared lit material.
 * The room is a rectangle centred on the origin (engine metres).
 */
export interface VenueFinish {
  /** Half width (x) and half depth (z) of the room. */
  half: readonly [number, number];
  /** Ceiling height, for the darkening where wall meets ceiling. */
  height: number;
  /** Strength of the baked-look darkening where walls meet floor, ceiling and each other, and at the feet of furniture (0 off, 1 full). */
  ao: number;
  /** Where the tile grid (0.5 m squares) starts, so grout lines fall on the seams between the tile boxes. */
  tileOrigin: readonly [number, number];
  /** Colour of the glancing-angle sheen on polished floors (wood, tile) and how strong it is (0..1). */
  sheen: { color: string; amount: number };
}

/**
 * How a part moves in the wind. (x, y, z) is the point that stays still, in engine coordinates: the foot of a palm or a tuft of grass, the top of a flag's pole edge.
 * `tree` and `grass` bend over their height (a tree's top moves about 18 cm, grass about 6 cm), `flag` ripples along its length away from the pole.
 * All parts of one palm share the same base, so the tree moves as one.
 */
export interface DecorSway {
  x: number;
  y: number;
  z: number;
  kind: 'tree' | 'grass' | 'flag';
}

/**
 * The open sky of an outdoor venue, drawn by small shaders that run on a clock: a sky dome (gradient, sun disc, drifting clouds), an animated sea and a few gulls.
 * Pure data in engine coordinates; `rendering/three/atmosphere.ts` turns it into three extra meshes. No textures, no post-processing, no extra lights.
 */
export interface VenueAtmosphere {
  /** Unit vector from the scene towards the sun (engine coordinates: x right, y up, z north). The directional light comes from here too. */
  sun: readonly [number, number, number];
  /** Sky colours: at the horizon (also the haze and the fog), half way up, at the top. */
  sky: { horizon: string; middle: string; zenith: string };
  /** The sea: everything north of `shoreZ` (engine z) is water out to the horizon, from shallow (at the shore) to deep. */
  sea: { shoreZ: number; shallow: string; mid: string; deep: string } | null;
  /** Gulls circling over the sea: centre (x, z), height and circle radius in metres, turning speed in radians per second (negative = clockwise). */
  gulls: ReadonlyArray<{ x: number; z: number; y: number; r: number; speed: number }>;
  /** The ground in sand: grain, ripples and a darker wet band just above the water line (the waves run up and dry again). */
  sand: { color: string; wet: string } | null;
}

/** A word on a wall or a table ("Registrar", "Memory wall"): drawn as an ordinary translated text on top of the 3D view, near the thing it names. */
export interface DecorSign {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Shown only while the camera is within this many metres. */
  within: number;
  /** The wall piece it belongs to: hidden together with it when the camera cuts that wall away. */
  group?: DecorGroup;
}

export interface VenueDecor {
  venueId: string;
  parts: readonly DecorPart[];
  /** Height of the outer walls (the default is the plain blockout height). */
  wallHeight: number;
  /** Underside of the ceiling; null when the room has none. The ceiling is hidden while the camera is above it. */
  ceilingHeight: number | null;
  raised: readonly RaisedArea[];
  /** Top of the seat cushions (metres above the floor or the dais): where a seated avatar's hips go. */
  seatHeight: number;
  signs: readonly DecorSign[];
  /** `sky` is only for an open-air venue: the colour behind the scene (a dressed hall keeps the default). */
  palette: { floor: string; wall: string; fog: string; sky?: string };
  fog: { near: number; far: number };
  /** Colour and strength of the two scene lights (the plain venues use white ones). */
  light: { sky: string; ground: string; skyIntensity: number; sun: string; sunIntensity: number };
  /** Surface shading (grain, grout, weave, corner darkening, floor sheen); a venue without it keeps plain flat colours. */
  finish?: VenueFinish;
  /** Open-air venues only: sky dome, sea, gulls and sand drawn by shaders, and the sun's direction for the light. */
  atmosphere?: VenueAtmosphere;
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
