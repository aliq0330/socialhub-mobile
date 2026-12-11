import type { RaisedArea } from '../../../engine/types.ts';

/**
 * Hand-placed decoration of one venue: pure data, in engine coordinates (x right, z forward, y up; metres).
 * It is drawn on top of what the layout already gives (outer walls, floor); the renderer merges the parts into a few meshes.
 */

/** Which piece of the room a part belongs to, so it can be hidden together with it. */
export type DecorGroup = 'static' | 'ceiling' | 'north' | 'south' | 'east' | 'west';

export type DecorShape = 'box' | 'cyl' | 'sph' | 'torus' | 'disc' | 'heart';

export interface DecorPart {
  shape: DecorShape;
  /** Centre. */
  x: number;
  y: number;
  z: number;
  /**
   * box: [width, height, depth] · cyl: [radiusTop, radiusBottom, height] · sph: [radius] · torus: [ringRadius, tubeRadius, arc (default full circle)]
   * disc: [radius, arc (default full circle)] · heart: [scale]
   */
  size: number[];
  color: string;
  /** Heading about the vertical axis (0 = +z, positive turns towards +x). For discs and hearts: the direction the front faces. */
  ry?: number;
  /** Raw tilt about the x axis (radians): a flat ring is π/2, a disc lying face up is -π/2, a slope that rises towards +z is positive. */
  rx?: number;
  /** Not lit (glass, bulbs, neon): drawn in its own colour whatever the light. */
  unlit?: boolean;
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
  palette: { floor: string; wall: string; fog: string };
  fog: { near: number; far: number };
  /** Colour and strength of the two scene lights (the plain venues use white ones). */
  light: { sky: string; ground: string; skyIntensity: number; sun: string; sunIntensity: number };
}

/** Height of the ground at (x, z): 0 on the flat floor, up to the dais height on a raised area, a slope on its ramp. */
export function groundHeight(decor: Pick<VenueDecor, 'raised'> | null | undefined, x: number, z: number): number {
  if (!decor) return 0;
  let h = 0;
  for (const r of decor.raised) {
    if (x < r.rect.minX || x > r.rect.maxX || z > r.rect.maxZ) continue;
    const t = Math.min(1, Math.max(0, (z - (r.rect.minZ - r.ramp)) / r.ramp));
    h = Math.max(h, r.height * t);
  }
  return h;
}
