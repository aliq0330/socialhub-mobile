import type { DecorGroup, DecorPart } from './types.ts';

/** Small builders shared by the venue decorations (the wedding hall has its own copy of the same ideas). Engine coordinates; y is up. */

export type Side = 'north' | 'south' | 'east' | 'west';
export type Opt = { ry?: number; rx?: number; rz?: number; unlit?: boolean; group?: DecorGroup };

export const SHADE = '#1B100A';
export const FLOOR_Y = 0.062;

/** A measuring stick for a hall: `hx` / `hz` are the half width and half depth, `wallH` the wall height. */
export function createKit(hx: number, hz: number, seed0 = 11) {
  const parts: DecorPart[] = [];
  let seed = seed0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const add = (p: DecorPart) => parts.push(p);
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, o: Opt = {}) => add({ shape: 'box', x, y, z, size: [w, h, d], color, ...o });
  const cyl = (rt: number, rb: number, h: number, color: string, x: number, y: number, z: number, o: Opt = {}) => add({ shape: 'cyl', x, y, z, size: [rt, rb, h], color, ...o });
  const sph = (r: number, color: string, x: number, y: number, z: number, o: Opt = {}) => add({ shape: 'sph', x, y, z, size: [r], color, ...o });
  const torus = (R: number, tube: number, color: string, x: number, y: number, z: number, o: Opt = {}, arc = Math.PI * 2) => add({ shape: 'torus', x, y, z, size: [R, tube, arc], color, ...o });
  const disc = (r: number, color: string, x: number, y: number, z: number, o: Opt = {}, arc = Math.PI * 2) => add({ shape: 'disc', x, y, z, size: [r, arc], color, ...o });
  const blob = (r: number, x: number, z: number, a: number, o: { y?: number; stretch?: number; ry?: number } = {}) => add({ shape: 'blob', x, y: o.y ?? FLOOR_Y, z, size: [r, a, o.stretch ?? 1], color: SHADE, ry: o.ry });
  const pad = (w: number, d: number, x: number, z: number, a: number, o: { y?: number; ry?: number; group?: DecorGroup } = {}) => add({ shape: 'pad', x, y: o.y ?? FLOOR_Y, z, size: [w, d, a], color: SHADE, ry: o.ry, group: o.group });

  /** A point against one wall: `along` runs along the wall, `inset` is the distance from the wall's inner face; `facing` is the heading that looks into the room. */
  const onWall = (side: Side, along: number, inset: number) => {
    if (side === 'north') return { x: along, z: hz - inset, facing: Math.PI };
    if (side === 'south') return { x: along, z: -hz + inset, facing: 0 };
    if (side === 'west') return { x: -hx + inset, z: along, facing: Math.PI / 2 };
    return { x: hx - inset, z: along, facing: -Math.PI / 2 };
  };
  /** A box on a wall: `len` along the wall, `thick` out from it. */
  const wallBox = (side: Side, along: number, y: number, inset: number, len: number, h: number, thick: number, color: string, o: Opt = {}) => {
    const p = onWall(side, along, inset);
    const alongX = side === 'north' || side === 'south';
    box(alongX ? len : thick, h, alongX ? thick : len, color, p.x, y, p.z, { group: side, ...o });
  };

  /**
   * A frame of reference for a piece of furniture that faces `rot` (0 = +z): local x is to its right, `f` is forward, y is up from `y0`.
   * Only upright things are placed through it (boxes, cylinders, spheres): a box is turned with the piece.
   */
  const frame = (x: number, y0: number, z: number, rot: number) => {
    const s = Math.sin(rot);
    const c = Math.cos(rot);
    const w = (lx: number, f: number) => ({ x: x + lx * c + f * s, z: z - lx * s + f * c });
    return {
      at: w,
      box: (sx: number, sy: number, sz: number, color: string, lx: number, ly: number, f: number, o: Opt = {}) => {
        const p = w(lx, f);
        box(sx, sy, sz, color, p.x, y0 + ly, p.z, { ...o, ry: rot + (o.ry ?? 0) });
      },
      cyl: (rt: number, rb: number, h: number, color: string, lx: number, ly: number, f: number, o: Opt = {}) => {
        const p = w(lx, f);
        cyl(rt, rb, h, color, p.x, y0 + ly, p.z, o);
      },
      sph: (r: number, color: string, lx: number, ly: number, f: number, o: Opt = {}) => {
        const p = w(lx, f);
        sph(r, color, p.x, y0 + ly, p.z, o);
      },
    };
  };

  return { parts, rnd, add, box, cyl, sph, torus, disc, blob, pad, onWall, wallBox, frame };
}
