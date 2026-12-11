import { WEDDING_DAIS } from '../../../engine/layouts/weddingHall.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import type { DecorGroup, DecorPart, DecorSign, VenueDecor } from './types.ts';

/**
 * The wedding registry office, dressed: parquet floor, red carpet with petals, a registrar's dais with a desk and a flower arch,
 * curtains, arched windows, chandeliers, a photo wall, a cake table, flower stands and a chair for every seat of the layout.
 * Engine coordinates; the hall is 18 m wide (x) and 24 m deep (z); the entrance is at -z, the registrar's dais at +z.
 * The chairs are generated from the layout's seats, so what is drawn is what you can sit on.
 */

const HX = 9;
const HZ = 12;
const WALL_H = 6;

// ---------------------------------------------------------------------------------------------------------------- palette
const GOLD = '#D9B25F';
const CREAM = '#F7F1E6';
const WAINSCOT = '#F1E6D3';
const PANEL = '#E7D9C1';
const WOOD = '#8A5A3C';
const WOOD_DARK = '#6B4128';
const WOOD_LIGHT = '#A56F4A';
const CARPET = '#A92B48';
const SAGE = '#DCE9E0';
const BORDEAUX = '#8E2B45';
const ROSE_CURTAIN = '#C9566F';
const LEAF = '#3F7E4D';
const LEAF_LIGHT = '#56995F';
const WARM = '#FFE9B0';
const BLOOMS = ['#FFFFFF', '#FFC2CF', '#FF8FA8', '#F7D56B'];

export function buildWeddingDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const parts: DecorPart[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  type Opt = { ry?: number; rx?: number; rz?: number; unlit?: boolean; group?: DecorGroup };
  const add = (p: DecorPart) => parts.push(p);
  const box = (w: number, h: number, d: number, color: string, x: number, y: number, z: number, o: Opt = {}) => add({ shape: 'box', x, y, z, size: [w, h, d], color, ...o });
  const cyl = (rt: number, rb: number, h: number, color: string, x: number, y: number, z: number, o: Opt = {}) => add({ shape: 'cyl', x, y, z, size: [rt, rb, h], color, ...o });
  const sph = (r: number, color: string, x: number, y: number, z: number, o: Opt = {}) => add({ shape: 'sph', x, y, z, size: [r], color, ...o });
  const torus = (R: number, tube: number, color: string, x: number, y: number, z: number, o: Opt = {}, arc = Math.PI * 2) => add({ shape: 'torus', x, y, z, size: [R, tube, arc], color, ...o });
  const disc = (r: number, color: string, x: number, y: number, z: number, o: Opt = {}, arc = Math.PI * 2) => add({ shape: 'disc', x, y, z, size: [r, arc], color, ...o });

  // Painted shadow and light (see `SOFT_SHAPES`): `shade` darkens, `light` brightens.
  const SHADE = '#1B100A';
  const FLOOR_Y = 0.062;
  const blob = (r: number, x: number, z: number, a: number, o: { y?: number; stretch?: number; ry?: number } = {}) => add({ shape: 'blob', x, y: o.y ?? FLOOR_Y, z, size: [r, a, o.stretch ?? 1], color: SHADE, ry: o.ry });
  const pad = (w: number, d: number, x: number, z: number, a: number, o: { y?: number; ry?: number; group?: DecorGroup } = {}) => add({ shape: 'pad', x, y: o.y ?? FLOOR_Y, z, size: [w, d, a], color: SHADE, ry: o.ry, group: o.group });
  const LIGHT = '#FFE7B3';

  // A piece lying against one wall: `along` runs along the wall, `inset` is the distance of its centre from the wall's inner face.
  const onWall = (side: 'north' | 'south' | 'east' | 'west', along: number, inset: number) => {
    if (side === 'north') return { x: along, z: HZ - inset, facing: Math.PI };
    if (side === 'south') return { x: along, z: -HZ + inset, facing: 0 };
    if (side === 'west') return { x: -HX + inset, z: along, facing: Math.PI / 2 };
    return { x: HX - inset, z: along, facing: -Math.PI / 2 };
  };
  /** A box on a wall: `len` along the wall, `thick` out from it. */
  const wallBox = (side: 'north' | 'south' | 'east' | 'west', along: number, y: number, inset: number, len: number, h: number, thick: number, color: string, o: Opt = {}) => {
    const p = onWall(side, along, inset);
    const alongX = side === 'north' || side === 'south';
    box(alongX ? len : thick, h, alongX ? thick : len, color, p.x, y, p.z, { group: side, ...o });
  };

  // ------------------------------------------------------------------------------------------------ floor: parquet, carpet, petals
  {
    const tones = ['#C99A63', '#BE8E58', '#D2A46E', '#B9874F'];
    for (let i = 0; i < 40; i += 1) {
      let z = -HZ;
      while (z < HZ - 0.01) {
        const len = Math.min(2.4 + rnd() * 2.4, HZ - z);
        box(0.43, 0.04, len - 0.02, tones[Math.floor(rnd() * tones.length)]!, -HX + 0.225 + i * 0.45, 0, z + len / 2);
        z += len;
      }
    }
  }
  box(1.8, 0.03, 19.4, CARPET, 0, 0.035, -2.3);
  for (const s of [-1, 1]) box(0.07, 0.034, 19.4, GOLD, s * 0.82, 0.037, -2.3);
  {
    const petal = ['#FFC2CF', '#FFFFFF', '#FF9FB5', '#FFE3EA'];
    for (let i = 0; i < 70; i += 1) disc(0.05 + rnd() * 0.03, petal[i % 4]!, (rnd() - 0.5) * 2.6, 0.058, -10.5 + rnd() * 16, { rx: -Math.PI / 2 }, Math.PI * 2);
  }
  for (const x of [-0.8, 0.8]) torus(0.45, 0.03, '#FFFFFF', x, 0.06, 3.3, { rx: Math.PI / 2, unlit: true });

  // ------------------------------------------------------------------------------------------------ walls: wainscot, rail, crown, panels
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.675, 0.05, long, 1.35, 0.1, WAINSCOT);
    wallBox(side, 0, 1.4, 0.08, long, 0.1, 0.16, GOLD);
    wallBox(side, 0, WALL_H - 0.11, 0.1, long, 0.22, 0.2, CREAM);
    const n = Math.floor(long / 1.8);
    for (let i = 0; i < n; i += 1) wallBox(side, -long / 2 + (i + 0.5) * (long / n), 0.72, 0.12, long / n - 0.4, 0.85, 0.04, PANEL);
  }
  // pilasters with gold capitals on the long walls
  for (const side of ['west', 'east'] as const) {
    for (const z of [-9, -4.5, 0, 4.5, 9]) {
      wallBox(side, z, 3.0, 0.15, 0.5, WALL_H - 0.4, 0.3, CREAM);
      wallBox(side, z, WALL_H - 0.4, 0.2, 0.62, 0.22, 0.42, GOLD);
      wallBox(side, z, 0.3, 0.2, 0.62, 0.22, 0.42, GOLD);
    }
    // wall lamps
    for (const z of [-9, -4.5, 0, 4.5, 9]) {
      wallBox(side, z + 0.0, 3.5, 0.4, 0.18, 0.3, 0.1, GOLD);
      const p = onWall(side, z, 0.5);
      sph(0.09, WARM, p.x, 3.75, p.z, { unlit: true, group: side });
    }
  }

  // ------------------------------------------------------------------------------------------------ arched windows (three on each long wall)
  for (const side of ['west', 'east'] as const) {
    for (const zc of [-7.2, -2.7, 1.8]) {
      const at = (lx: number, inset: number) => onWall(side, zc + lx, inset);
      const g = at(0, 0.12);
      wallBox(side, zc, 2.85, 0.1, 1.7, 2.6, 0.04, '#FFF6DA', { unlit: true });
      disc(0.85, '#FFF6DA', g.x, 4.15, g.z, { ry: g.facing, unlit: true, group: side }, Math.PI);
      wallBox(side, zc - 0.88, 2.85, 0.09, 0.09, 2.66, 0.12, '#FFFFFF');
      wallBox(side, zc + 0.88, 2.85, 0.09, 0.09, 2.66, 0.12, '#FFFFFF');
      wallBox(side, zc, 2.85, 0.09, 0.06, 2.66, 0.1, '#FFFFFF');
      wallBox(side, zc, 2.85, 0.09, 1.85, 0.06, 0.1, '#FFFFFF');
      torus(0.88, 0.05, '#FFFFFF', g.x, 4.15, g.z, { ry: g.facing, group: side }, Math.PI);
      wallBox(side, zc, 1.5, 0.2, 2.1, 0.12, 0.3, CREAM); // sill
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k += 1) wallBox(side, zc + s * (1.15 + k * 0.13), 2.9, 0.18 + (k % 2) * 0.03, 0.14, 3.5, 0.12 + (k % 2) * 0.08, k % 2 ? ROSE_CURTAIN : CARPET);
        wallBox(side, zc + s * 1.4, 2.0, 0.23, 0.5, 0.06, 0.1, GOLD);
      }
    }
  }

  // ------------------------------------------------------------------------------------------------ back wall: drapes, flower arch, ring emblem, garland
  {
    const z0 = HZ - 0.2;
    for (const s of [-1, 1]) {
      for (let k = 0; k < 7; k += 1) box(0.2, 5.2 - (k % 2) * 0.1, 0.16 + (k % 2) * 0.1, k % 2 ? ROSE_CURTAIN : BORDEAUX, s * (4.3 + k * 0.2), 2.8, z0 - 0.12, { group: 'north' });
      box(1.5, 0.08, 0.18, GOLD, s * 4.95, 2.4, z0 - 0.3, { group: 'north' });
    }
    box(11, 0.25, 0.25, WOOD, 0, 5.55, z0 - 0.15, { group: 'north' });
    torus(2.35, 0.14, LEAF, 0, 2.2, z0 - 0.3, { group: 'north' }, Math.PI);
    for (const s of [-1, 1]) box(0.28, 2.2, 0.28, LEAF, s * 2.35, 1.1, z0 - 0.3, { group: 'north' });
    for (let i = 0; i <= 36; i += 1) {
      const a = Math.PI * (i / 36);
      const r = 2.35 + (rnd() - 0.5) * 0.18;
      sph(0.15 + rnd() * 0.07, [...BLOOMS, '#FFFFFF'][i % 5]!, Math.cos(a) * r, 2.2 + Math.sin(a) * r, z0 - 0.42, { group: 'north' });
      if (i % 2 === 0) sph(0.1, LEAF, Math.cos(a) * (r + 0.18), 2.2 + Math.sin(a) * (r + 0.18), z0 - 0.38, { group: 'north' });
    }
    for (const sx of [-1, 1]) for (let j = 0; j < 9; j += 1) sph(0.17 + rnd() * 0.06, BLOOMS[j % 3]!, sx * 2.35 + (rnd() - 0.5) * 0.15, 0.3 + j * 0.25, z0 - 0.42, { group: 'north' });
    disc(1.05, '#FFFFFF', 0, 3.55, z0 - 0.02, { ry: Math.PI, group: 'north' });
    torus(0.98, 0.06, GOLD, 0, 3.55, z0 - 0.06, { group: 'north' });
    add({ shape: 'heart', x: 0, y: 3.55, z: z0 - 0.07, size: [0.95], color: '#FF6B5E', ry: Math.PI, unlit: true, group: 'north' });
    for (let i = 0; i <= 26; i += 1) {
      const t = i / 26;
      sph(0.1, i % 2 ? '#FFC2CF' : '#FFFFFF', -4.8 + 9.6 * t, 5.3 - 0.8 * Math.sin(Math.PI * t), z0 - 0.15, { group: 'north' });
    }
    // two flags
    for (const [x, c, d] of [[-3.1, '#FF6B5E', 1], [3.1, '#5B4BDB', -1]] as const) {
      cyl(0.04, 0.04, 3.6, WOOD, x, 1.8, z0 - 0.9);
      box(1.0, 0.65, 0.03, c, x + d * 0.5, 3.2, z0 - 0.9);
      sph(0.07, GOLD, x, 3.65, z0 - 0.9);
    }
  }

  // ------------------------------------------------------------------------------------------------ the dais, the desk and the registrar's chair
  const PY = WEDDING_DAIS.height;
  box(9, PY, 4.4, WOOD_DARK, 0, PY / 2, 9.8);
  box(9, 0.04, 0.3, GOLD, 0, PY + 0.02, 7.62);
  box(1.8, 0.034, 4.4, CARPET, 0, PY + 0.017, 9.8);
  {
    // the ramp in front of the dais: a slab that rises 0.2 m over 0.5 m, with the carpet on it
    const ang = Math.atan2(PY, WEDDING_DAIS.ramp);
    const len = Math.hypot(PY, WEDDING_DAIS.ramp);
    box(9, 0.04, len, WOOD, 0, PY / 2 - 0.025, 7.35, { rx: ang });
    box(1.8, 0.03, len, CARPET, 0, PY / 2 - 0.0, 7.35, { rx: ang });
    // the two side ramps: the dais is also entered from the sides (a slab that rises towards the dais)
    const side = WEDDING_DAIS.sideRamp ?? 0;
    if (side > 0) {
      const sAng = Math.atan2(PY, side);
      const sLen = Math.hypot(PY, side);
      const depth = WEDDING_DAIS.rect.maxZ - WEDDING_DAIS.rect.minZ;
      const zc = (WEDDING_DAIS.rect.minZ + WEDDING_DAIS.rect.maxZ) / 2;
      for (const s of [-1, 1]) {
        box(sLen, 0.04, depth, WOOD, s * (4.5 + side / 2), PY / 2 - 0.025, zc, { rz: -s * sAng });
        box(0.06, 0.05, depth, GOLD, s * (4.5 + side + 0.01), 0.025, zc);
      }
    }
  }
  {
    const dz = 9.4;
    pad(5.6, 2.0, 0, dz, 0.36, { y: PY + 0.04 });
    box(4.6, 0.12, 1.2, WOOD_LIGHT, 0, PY + 1.0, dz);
    box(4.2, 0.9, 1.0, WOOD, 0, PY + 0.48, dz + 0.04);
    for (const x of [-1.5, -0.5, 0.5, 1.5]) box(0.8, 0.62, 0.05, '#7A4D31', x, PY + 0.5, dz - 0.5);
    for (const x of [-2.15, 2.15]) box(0.2, 1.0, 1.1, WOOD_DARK, x, PY + 0.52, dz);
    box(1.34, 0.32, 0.03, GOLD, 0, PY + 0.86, dz - 0.51); // name plate (no lettering: text is not drawn into the scene)
    box(1.2, 0.24, 0.035, CREAM, 0, PY + 0.86, dz - 0.52);
    box(0.7, 0.07, 0.5, CREAM, 0.9, PY + 1.095, dz - 0.05);
    box(0.66, 0.03, 0.46, CARPET, 0.9, PY + 1.07, dz - 0.05);
    for (const x of [-0.7, -0.4]) {
      box(0.22, 0.06, 0.22, '#F5C2CD', x, PY + 1.09, dz - 0.1);
      torus(0.045, 0.012, GOLD, x, PY + 1.15, dz - 0.1, { rx: Math.PI / 2 });
    }
    cyl(0.09, 0.07, 0.3, '#FFFFFF', -1.5, PY + 1.21, dz);
    for (let i = 0; i < 6; i += 1) sph(0.1, i % 2 ? '#FFC2CF' : '#FFFFFF', -1.5 + (rnd() - 0.5) * 0.25, PY + 1.42 + rnd() * 0.12, dz + (rnd() - 0.5) * 0.2);
    cyl(0.012, 0.012, 0.3, '#333333', 1.7, PY + 1.21, dz - 0.2);
    sph(0.03, '#333333', 1.7, PY + 1.37, dz - 0.2);
  }

  // ------------------------------------------------------------------------------------------------ chairs (one for every seat of the layout)
  const chair = (x: number, z: number, ry: number, o: { y?: number; cushion?: string; ribbon?: string; flowers?: boolean; high?: boolean }) => {
    const y0 = o.y ?? 0;
    const cushion = o.cushion ?? CREAM;
    const s = Math.sin(ry);
    const c = Math.cos(ry);
    // local (right, forward) -> world
    const w = (lx: number, lz: number) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c });
    const put = (sx: number, sy: number, sz: number, lx: number, ly: number, lz: number, color: string) => {
      const p = w(lx, lz);
      box(sx, sy, sz, color, p.x, y0 + ly, p.z, { ry });
    };
    put(0.5, 0.05, 0.48, 0, 0.42, 0, WOOD);
    put(0.46, 0.07, 0.44, 0, 0.47, 0, cushion);
    if (o.high) {
      put(0.7, 1.15, 0.1, 0, 1.1, -0.3, CARPET);
      put(0.78, 1.25, 0.06, 0, 1.12, -0.35, WOOD);
    } else {
      put(0.5, 0.62, 0.05, 0, 0.76, -0.22, WOOD);
      put(0.4, 0.32, 0.05, 0, 0.78, -0.19, cushion);
    }
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) put(0.04, 0.42, 0.04, lx * 0.21, 0.21, lz * 0.2, WOOD_DARK);
    if (o.ribbon) {
      put(0.05, 0.3, 0.02, 0, 0.93, -0.27, o.ribbon);
      for (const dx of [-0.05, 0.05]) { const p = w(dx, -0.27); sph(0.045, o.ribbon, p.x, y0 + 1.1, p.z); }
    }
    if (o.flowers) for (let i = 0; i < 5; i += 1) { const p = w((i - 2) * 0.07, -0.27); sph(0.06, BLOOMS[i % 2]!, p.x, y0 + 1.0 + rnd() * 0.05, p.z); }
  };
  for (const seat of layout.seats) {
    const id = seat.id;
    const onDais = id.startsWith('witness-') || id === 'registrar';
    blob(0.5, seat.x, seat.z + (onDais ? 0 : 0.02), 0.34, { y: onDais ? (id === 'registrar' ? PY + 0.04 : PY + 0.012) : FLOOR_Y });
    if (id.startsWith('guest-')) chair(seat.x, seat.z, seat.rot, { ribbon: Math.abs(seat.x) === 3.0 ? '#FF8FA8' : undefined });
    else if (id.startsWith('partner-')) chair(seat.x, seat.z, seat.rot, { cushion: '#F5C2CD', flowers: true, ribbon: CARPET });
    else if (id.startsWith('witness-')) chair(seat.x, seat.z, seat.rot, { y: PY, cushion: SAGE });
    else if (id === 'registrar') chair(seat.x, seat.z, seat.rot, { y: PY, high: true });
    else chair(seat.x, seat.z, seat.rot, {});
  }

  // ------------------------------------------------------------------------------------------------ aisle flower stands
  for (const z of [-4.2, -1.4, 1.4, 4.0]) {
    for (const s of [-1, 1]) {
      const x = s * 1.5;
      blob(0.62, x, z, 0.32);
      cyl(0.16, 0.2, 0.95, CREAM, x, 0.475, z);
      cyl(0.22, 0.17, 0.08, GOLD, x, 0.95, z);
      for (let i = 0; i < 10; i += 1) sph(0.12 + rnd() * 0.06, BLOOMS[i % 4]!, x + (rnd() - 0.5) * 0.45, 1.15 + rnd() * 0.28, z + (rnd() - 0.5) * 0.45);
      for (let i = 0; i < 5; i += 1) sph(0.1, LEAF, x + (rnd() - 0.5) * 0.6, 1.05 + rnd() * 0.15, z + (rnd() - 0.5) * 0.6);
    }
  }

  // ------------------------------------------------------------------------------------------------ ceiling: slab, beams, chandeliers, fairy lights
  box(2 * HX, 0.2, 2 * HZ, '#F4EDE0', 0, WALL_H + 0.1, 0, { group: 'ceiling' });
  for (const z of [-9, -3, 3, 9]) box(2 * HX, 0.28, 0.32, WOOD, 0, WALL_H - 0.12, z, { group: 'ceiling' });
  for (const x of [-6, 0, 6]) box(0.32, 0.26, 2 * HZ, WOOD, x, WALL_H - 0.12, 0, { group: 'ceiling' });
  for (const z of [-6, 0, 6]) {
    const y = WALL_H - 1.5;
    const o = { group: 'ceiling' as const };
    cyl(0.02, 0.02, 1.3, '#9B7A2E', 0, y + 0.75, z, o);
    torus(0.75, 0.04, GOLD, 0, y, z, { ...o, rx: Math.PI / 2 });
    torus(0.45, 0.03, GOLD, 0, y + 0.18, z, { ...o, rx: Math.PI / 2 });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      cyl(0.025, 0.025, 0.18, '#FFF8E6', Math.cos(a) * 0.75, y + 0.1, z + Math.sin(a) * 0.75, o);
      sph(0.045, WARM, Math.cos(a) * 0.75, y + 0.24, z + Math.sin(a) * 0.75, { ...o, unlit: true });
    }
    sph(0.1, WARM, 0, y - 0.12, z, { ...o, unlit: true });
  }
  for (const z of [-9, -3, 3, 9]) for (let i = 0; i <= 24; i += 1) { const t = i / 24; box(0.07, 0.07, 0.07, WARM, -HX + 0.4 + (2 * HX - 0.8) * t, WALL_H - 0.35 - 0.45 * Math.sin(Math.PI * t), z, { unlit: true, group: 'ceiling' }); }

  // ------------------------------------------------------------------------------------------------ entrance door (front wall)
  {
    const side = 'south';
    wallBox(side, 0, 1.75, 0.1, 3.1, 3.5, 0.18, CREAM);
    const g = onWall(side, 0, 0.12);
    torus(1.55, 0.09, CREAM, g.x, 3.5, g.z, { group: side }, Math.PI);
    wallBox(side, -0.74, 1.6, 0.2, 1.45, 3.2, 0.12, '#7A4D31');
    wallBox(side, 0.74, 1.6, 0.2, 1.45, 3.2, 0.12, '#7A4D31');
    for (const s of [-1, 1]) for (const y of [0.8, 2.3]) wallBox(side, s * 0.74, y, 0.28, 1.1, 1.1, 0.04, '#8F5C3B');
    const w = onWall(side, 0, 0.34);
    torus(0.42, 0.07, LEAF, w.x, 2.45, w.z, { group: side });
    for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2; sph(0.08, i % 2 ? '#FFC2CF' : '#FFFFFF', w.x + Math.cos(a) * 0.42, 2.45 + Math.sin(a) * 0.42, w.z + 0.02, { group: side }); }
  }

  // ------------------------------------------------------------------------------------------------ guestbook table, photo wall, cake table, plants
  {
    const x = -3.2;
    const z = -10.6;
    pad(2.0, 1.3, x, z, 0.3);
    box(1.4, 0.06, 0.7, CREAM, x, 0.9, z);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) box(0.05, 0.9, 0.05, WOOD, x + sx * 0.62, 0.45, z + sz * 0.3);
    box(0.5, 0.05, 0.36, CARPET, x - 0.1, 0.96, z);
    box(0.46, 0.04, 0.32, CREAM, x - 0.1, 1.0, z);
    for (let i = 0; i < 4; i += 1) sph(0.07, BLOOMS[i % 2]!, x + 0.5 + i * 0.03, 1.02 + i * 0.01, z + 0.1);
  }
  {
    const wx = -HX + 0.2;
    const o = { group: 'west' as const };
    box(0.1, 3.4, 4.2, '#E8F0E6', wx, 2.3, 4.6, o);
    box(0.14, 3.5, 0.1, GOLD, wx + 0.02, 2.3, 2.45, o);
    box(0.14, 3.5, 0.1, GOLD, wx + 0.02, 2.3, 6.75, o);
    for (let i = 0; i < 80; i += 1) sph(0.1 + rnd() * 0.06, rnd() > 0.3 ? LEAF : LEAF_LIGHT, wx + 0.15 + rnd() * 0.15, 0.8 + rnd() * 3.0, 2.7 + rnd() * 3.8, o);
    for (let i = 0; i < 16; i += 1) sph(0.12 + rnd() * 0.05, BLOOMS[i % 3]!, wx + 0.3, 0.9 + rnd() * 2.8, 2.8 + rnd() * 3.6, o);
    add({ shape: 'heart', x: wx + 0.45, y: 2.7, z: 4.6, size: [1.5], color: '#FF5C7A', ry: Math.PI / 2, unlit: true, group: 'west' });
    cyl(0.02, 0.02, 1.6, '#222222', -6.2, 0.8, 4.6);
    torus(0.3, 0.03, '#FFFFFF', -6.2, 1.7, 4.6, { unlit: true });
    box(0.4, 0.04, 0.4, '#333333', -6.2, 0.02, 4.6);
  }
  {
    const x = 7.7;
    const z = -6.2;
    pad(1.9, 3.1, x, z, 0.32);
    box(0.92, 0.9, 2.22, WAINSCOT, x, 0.45, z);
    box(0.94, 0.04, 2.24, GOLD, x, 0.92, z);
    cyl(0.34, 0.34, 0.2, '#FFFFFF', x, 1.13, z + 0.2);
    cyl(0.25, 0.25, 0.2, '#FFE3EA', x, 1.33, z + 0.2);
    cyl(0.16, 0.16, 0.2, '#FFFFFF', x, 1.53, z + 0.2);
    sph(0.07, '#FF5C7A', x, 1.68, z + 0.2);
    for (let i = 0; i < 6; i += 1) cyl(0.025, 0.02, 0.18, '#E8F4FF', x - 0.1, 1.04, z - 0.9 + i * 0.12);
    for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2; sph(0.05, '#FFC2CF', x + Math.cos(a) * 0.36, 1.05, z + 0.2 + Math.sin(a) * 0.36); }
    box(1.3, 0.28, 0.03, '#FFE3EA', HX - 0.17, 2.4, z, { group: 'east' });
  }
  for (const [x, z, s] of [[-HX + 0.9, -HZ + 0.9, 1.1], [-HX + 0.9, HZ - 0.9, 1.2], [HX - 0.9, HZ - 0.9, 1.2], [HX - 0.9, -HZ + 0.9, 1.1]] as const) {
    blob(0.9 * s, x, z, 0.32);
    cyl(0.28 * s, 0.22 * s, 0.5 * s, '#E8DCC8', x, 0.25 * s, z);
    for (let i = 0; i < 12; i += 1) { const a = rnd() * 6.28; const r = rnd() * 0.3 * s; sph(0.24 * s, i % 3 ? LEAF : LEAF_LIGHT, x + Math.cos(a) * r, (0.8 + rnd() * 1.1) * s, z + Math.sin(a) * r); }
  }

  // ------------------------------------------------------------------------------------------------ painted shadow along the walls and the dais, painted light from the windows
  pad(2 * HX - 0.4, 1.3, 0, HZ - 0.55, 0.26);
  pad(2 * HX - 0.4, 1.3, 0, -HZ + 0.55, 0.26);
  pad(1.3, 2 * HZ - 0.4, -HX + 0.55, 0, 0.26);
  pad(1.3, 2 * HZ - 0.4, HX - 0.55, 0, 0.26);
  pad(9.6, 1.2, 0, WEDDING_DAIS.rect.minZ - WEDDING_DAIS.ramp - 0.35, 0.22);
  for (const side of ['west', 'east'] as const) {
    for (const zc of [-7.2, -2.7, 1.8]) {
      const top = onWall(side, zc, 0.1);
      add({ shape: 'shaft', x: top.x, y: 4.1, z: top.z, size: [1.7, 3.9, 4.4, 0.2], color: LIGHT, ry: top.facing, group: side });
      const spot = onWall(side, zc, 0.1 + 5.2);
      add({ shape: 'glow', x: spot.x, y: FLOOR_Y + 0.004, z: spot.z, size: [2.2, 3.6, 0.2], color: LIGHT, ry: top.facing });
    }
  }

  const signs: DecorSign[] = [
    { id: 'registrar-desk', x: 0, y: PY + 1.55, z: 8.7, within: 16 },
    { id: 'guestbook', x: -3.2, y: 1.55, z: -10.6, within: 12 },
    { id: 'photo-wall', x: -HX + 0.5, y: 4.35, z: 4.6, within: 16, group: 'west' },
    { id: 'congrats', x: HX - 0.4, y: 2.55, z: -6.2, within: 14, group: 'east' },
  ];

  return {
    venueId: 'wedding-registry-office',
    parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised: [WEDDING_DAIS],
    seatHeight: 0.5,
    signs,
    palette: { floor: '#C2935C', wall: SAGE, fog: '#D8D0C0' },
    fog: { near: 30, far: 70 },
    light: { sky: '#FFF1D8', ground: '#8C7A64', skyIntensity: 1.25, sun: '#FFE6BE', sunIntensity: 1.5 },
  };
}
