import { SOFT_SHAPES, type DecorGroup, type DecorPart, type DecorSway, type SurfaceKind } from './types.ts';

/** Small builders shared by the venue decorations (the wedding hall has its own copy of the same ideas). Engine coordinates; y is up. */

export type Side = 'north' | 'south' | 'east' | 'west';
export type Opt = { ry?: number; rx?: number; rz?: number; unlit?: boolean; group?: DecorGroup; sway?: DecorSway; surface?: SurfaceKind };

export const SHADE = '#1B100A';
export const FLOOR_Y = 0.062;

/** A measuring stick for a hall: `hx` / `hz` are the half width and half depth, `wallH` the wall height. */
export function createKit(hx: number, hz: number, seed0 = 11) {
  const parts: DecorPart[] = [];
  let seed = seed0;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  /** The material given to every lit solid part added from now on (`surf('wood')` ... `surf()` to stop); a part's own `surface` wins. */
  let current: SurfaceKind | undefined;
  const surf = (kind?: SurfaceKind) => {
    current = kind;
  };
  const add = (p: DecorPart) => parts.push(current && p.surface === undefined && !p.unlit && !p.sway && !SOFT_SHAPES.includes(p.shape) ? { ...p, surface: current } : p);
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

  // ---- cosy extras shared by the café and the restaurant: pictures, rugs, fairy lights, plants
  const ART = ['#C0756A', '#6AA79F', '#E8B84A', '#7A8FB5', '#B5643C', '#F1E6D2', '#3E6FB0', '#8FB06A', '#D9684A', '#2F6B66'];
  const art = () => ART[Math.floor(rnd() * ART.length)]!;
  /** A framed picture on a wall (abstract art of two or three blocks). `style` 0 blocks, 1 circle and bar, 2 bars. */
  const framed = (side: Side, along: number, y: number, w: number, h: number, frameC = '#3B2A1E', style = 0, inset = 0.06) => {
    wallBox(side, along, y, inset, w + 0.1, h + 0.1, 0.05, frameC);
    wallBox(side, along, y, inset + 0.02, w, h, 0.03, '#F6F0E2');
    // each block of the picture stands a centimetre in front of the one before: blocks that overlap in one plane tear on a phone
    let layer = 0;
    const at = (a: number, dy: number, aw: number, ah: number, c: string) => wallBox(side, along + a, y + dy, inset + 0.04 + 0.01 * layer++, aw, ah, 0.02, c);
    if (style === 0) {
      at(-w * 0.1, h * 0.1, w * 0.6, h * 0.5, art());
      at(w * 0.22, -h * 0.18, w * 0.3, h * 0.3, art());
    } else if (style === 1) {
      const p = onWall(side, along, inset + 0.05);
      disc(Math.min(w, h) * 0.32, art(), p.x, y, p.z, { ry: p.facing, group: side });
      at(0, -h * 0.3, w * 0.8, h * 0.12, art());
    } else {
      for (let i = 0; i < 4; i += 1) {
        const bh = h * (0.3 + rnd() * 0.5);
        at(-w * 0.33 + i * w * 0.22, -h * 0.5 + bh / 2 + h * 0.15, w * 0.18, bh, art());
      }
    }
  };
  const GALLERY_SIZES: ReadonlyArray<readonly [number, number]> = [[0.4, 0.5], [0.5, 0.4], [0.35, 0.35], [0.45, 0.6]];
  const gallery = (side: Side, along: number, y: number, cols: number, rows: number, inset = 0.06, gap = 0.12) => {
    for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
      const [w, h] = GALLERY_SIZES[(r * cols + c) % GALLERY_SIZES.length]!;
      framed(side, along + (c - (cols - 1) / 2) * (0.62 + gap), y + (r - (rows - 1) / 2) * (0.7 + gap), w, h, ['#3B2A1E', '#F1E6D2', '#222222', '#B5643C'][(r + c) % 4]!, (r + c) % 3, inset);
    }
  };
  /** A woven rug: border colour `c1`, field `c2`, four stripes. */
  const rug = (x: number, z: number, w: number, d: number, c1: string, c2: string, y = 0.034) => {
    // three layers at least 8 mm apart: closer ones flicker on a phone's depth buffer
    box(w, 0.012, d, c1, x, y, z);
    box(w - 0.18, 0.012, d - 0.18, c2, x, y + 0.008, z);
    for (let i = 0; i < 4; i += 1) box(w - 0.4, 0.012, 0.05, c1, x, y + 0.016, z - d / 2 + 0.3 + (i * (d - 0.6)) / 3);
  };
  /** Little warm bulbs on a sagging string (they glow, so they are drawn unlit). */
  const fairy = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, n = 14, sag = 0.25, group: DecorGroup = 'ceiling') => {
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      sph(0.026, '#FFE9B0', x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag, z0 + (z1 - z0) * t, { unlit: true, group });
    }
  };
  /** A plant in a pot on the floor. */
  const plant = (x: number, z: number, s = 1, potColor = '#B5643C') => {
    blob(0.45 * s, x, z, 0.3);
    cyl(0.26 * s, 0.2 * s, 0.45 * s, potColor, x, 0.225 * s, z);
    for (let i = 0; i < 12; i += 1) {
      const a = rnd() * 6.28;
      const r = rnd() * 0.28 * s;
      sph(0.22 * s, i % 3 ? '#3F7E4D' : '#56995F', x + Math.cos(a) * r, (0.75 + rnd() * 0.9) * s, z + Math.sin(a) * r);
    }
  };
  /** A hanging basket under the ceiling: cord, pot and trailing leaves. */
  const hangPlant = (x: number, y: number, z: number, drop = 0.9) => {
    const o = { group: 'ceiling' as const };
    cyl(0.008, 0.008, drop, '#8A6A3A', x, y - drop / 2, z, o);
    cyl(0.14, 0.1, 0.16, '#C9B38A', x, y - drop - 0.05, z, o);
    for (let i = 0; i < 9; i += 1) {
      const a = rnd() * 6.28;
      const len = 0.25 + rnd() * 0.5;
      sph(0.1, i % 2 ? '#3F7E4D' : '#56995F', x + Math.cos(a) * (0.1 + rnd() * 0.08), y - drop - 0.12 - rnd() * len, z + Math.sin(a) * (0.1 + rnd() * 0.08), o);
    }
  };

  return { parts, rnd, surf, add, box, cyl, sph, torus, disc, blob, pad, onWall, wallBox, frame, framed, gallery, rug, fairy, plant, hangPlant };
}
