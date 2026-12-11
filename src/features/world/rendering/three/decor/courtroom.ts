import { COURT_DAIS, COURT_WITNESS_STAND } from '../../../engine/layouts/courtroom.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The courtroom, dressed: dark parquet, a green rug in the well and a green runner through the gallery, walnut panelling, a raised judge's bench with the seal and the flags behind it,
 * the clerk's desk, the prosecution's and the defence's tables, a witness stand, a balustrade with a swing gate, a public gallery, tall windows and green pendant lamps.
 * Engine coordinates; the hall is 20 m wide (x) and 22 m deep (z); the entrance is at -z, the judge's bench at +z.
 * The chairs are generated from the layout's seats, so what is drawn is what you can sit on.
 */

const HX = 10;
const HZ = 11;
const WALL_H = 5.4;

// ---------------------------------------------------------------------------------------------------------------- palette
const GOLD = '#D4AE5A';
const CREAM = '#F2EBDD';
const PLASTER = '#E6DCC6';
const WOOD = '#6B4429';
const WOOD_DARK = '#4E301C';
const WOOD_LIGHT = '#8A5B38';
const PANEL = '#5C3A23';
const GREEN = '#2F5A48';
const GREEN_DARK = '#244638';
const WARM = '#FFE9B0';
const LEAF = '#3F7E4D';
const LEAF_LIGHT = '#56995F';
const LIGHT = '#FFE7B3';

export function buildCourtroomDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 11);
  const { parts, rnd, add, box, cyl, sph, torus, disc, blob, pad, onWall, wallBox, frame } = k;
  const raised = [COURT_DAIS, COURT_WITNESS_STAND];
  const PY = COURT_DAIS.height;
  const WY = COURT_WITNESS_STAND.height;

  // ------------------------------------------------------------------------------------------------ floor: parquet, rug, runner
  {
    const tones = ['#6B4A30', '#5F4129', '#755236', '#563A25'];
    for (let i = 0; i < 40; i += 1) {
      let z = -HZ;
      while (z < HZ - 0.01) {
        const len = Math.min(2.2 + rnd() * 2.2, HZ - z);
        box(0.48, 0.04, len - 0.02, tones[Math.floor(rnd() * tones.length)]!, -HX + 0.25 + i * 0.5, 0, z + len / 2);
        z += len;
      }
    }
    box(15, 0.03, 8.4, GREEN, 0, 0.035, 5.2);
    for (const z of [1.0, 9.4]) box(15.3, 0.04, 0.12, GOLD, 0, 0.04, z); // top 0.06: 10 mm over the green carpet (0.05)
    box(1.8, 0.03, 12, GREEN_DARK, 0, 0.038, -5.2);
    for (const s of [-1, 1]) box(0.07, 0.04, 12, GOLD, s * 0.82, 0.042, -5.2); // top 0.062 over the dark runner (0.053)
  }

  // ------------------------------------------------------------------------------------------------ walls: wainscot, panels, rail, crown, pilasters
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 1.25, 0.06, long, 2.5, 0.12, WOOD);
    wallBox(side, 0, 2.55, 0.1, long, 0.12, 0.2, WOOD_LIGHT);
    wallBox(side, 0, 0.07, 0.08, long, 0.14, 0.16, WOOD_DARK);
    wallBox(side, 0, 2.66, 0.07, long, 0.07, 0.14, GOLD);
    wallBox(side, 0, WALL_H - 0.14, 0.1, long, 0.28, 0.24, CREAM);
    const n = Math.floor(long / 1.6);
    for (let i = 0; i < n; i += 1) {
      const a = -long / 2 + (i + 0.5) * (long / n);
      if (side === 'south' && Math.abs(a) < 1.9) continue; // the door stands here
      wallBox(side, a, 1.2, 0.13, long / n - 0.34, 1.9, 0.05, PANEL);
      wallBox(side, a, 1.2, 0.16, long / n - 0.5, 1.7, 0.03, WOOD);
    }
  }
  for (const side of ['west', 'east'] as const) {
    for (const z of [-8.5, -3, 2.5, 8]) {
      wallBox(side, z, 2.7 + (WALL_H - 2.7) / 2 - 0.15, 0.15, 0.5, WALL_H - 2.7, 0.3, CREAM);
      wallBox(side, z, WALL_H - 0.4, 0.2, 0.62, 0.2, 0.4, GOLD);
      wallBox(side, z, 2.8, 0.2, 0.62, 0.2, 0.4, GOLD);
    }
    // wall lamps
    for (const z of [-8, -3.5, 1, 5.5]) {
      wallBox(side, z, 3.7, 0.4, 0.18, 0.3, 0.1, GOLD);
      const p = onWall(side, z, 0.5);
      sph(0.09, WARM, p.x, 3.95, p.z, { unlit: true, group: side });
    }
  }

  // ------------------------------------------------------------------------------------------------ tall windows (three on each long wall), curtains, light beams
  for (const side of ['west', 'east'] as const) {
    for (const zc of [-6.5, -1, 4.5]) {
      const g = onWall(side, zc, 0.1);
      wallBox(side, zc, 3.65, 0.1, 1.5, 1.7, 0.04, '#FFF6DA', { unlit: true });
      disc(0.75, '#FFF6DA', g.x, 4.5, g.z, { ry: g.facing, unlit: true, group: side }, Math.PI);
      wallBox(side, zc - 0.78, 3.65, 0.09, 0.09, 1.76, 0.14, CREAM);
      wallBox(side, zc + 0.78, 3.65, 0.09, 0.09, 1.76, 0.14, CREAM);
      wallBox(side, zc, 3.65, 0.09, 0.06, 1.76, 0.1, CREAM);
      wallBox(side, zc, 3.65, 0.09, 1.5, 0.06, 0.1, CREAM);
      wallBox(side, zc, 2.8, 0.09, 1.65, 0.09, 0.14, CREAM);
      torus(0.78, 0.05, CREAM, g.x, 4.5, g.z, { ry: g.facing, group: side }, Math.PI);
      wallBox(side, zc, 2.72, 0.22, 1.9, 0.12, 0.3, CREAM); // sill
      for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) wallBox(side, zc + s * (1.0 + i * 0.11), 3.85, 0.18 + (i % 2) * 0.03, 0.12, 2.9, 0.1 + (i % 2) * 0.05, i % 2 ? '#3E7A62' : '#2A5846');
      const top = onWall(side, zc, 0.1);
      add({ shape: 'shaft', x: top.x, y: 4.6, z: top.z, size: [1.6, 4.4, 4.4, 0.18], color: LIGHT, ry: top.facing, group: side });
      const spot = onWall(side, zc, 0.1 + 5.2);
      add({ shape: 'glow', x: spot.x, y: FLOOR_Y + 0.004, z: spot.z, size: [2.0, 3.4, 0.18], color: LIGHT, ry: top.facing });
    }
  }

  // ------------------------------------------------------------------------------------------------ back wall: panelling, sunburst seal, scales, motto plaque, two flags
  {
    const z0 = HZ - 0.2;
    const o = { group: 'north' as const };
    box(9.6, 3.2, 0.12, WOOD_DARK, 0, 3.3, z0 - 0.02, o);
    box(9.6, 0.12, 0.2, GOLD, 0, 4.95, z0 - 0.1, o);
    for (let i = -4; i <= 4; i += 1) box(1.0, 2.6, 0.05, PANEL, i * 1.08, 3.3, z0 - 0.1, o);
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      box(0.06, 1.05, 0.03, GOLD, Math.cos(a) * 1.05, 3.35 + Math.sin(a) * 1.05, z0 - 0.2, { ...o, rz: a - Math.PI / 2 });
    }
    disc(0.85, CREAM, 0, 3.35, z0 - 0.18, { ...o, ry: Math.PI, unlit: true });
    torus(0.82, 0.06, GOLD, 0, 3.35, z0 - 0.2, o);
    // the scales of justice
    cyl(0.03, 0.03, 1.0, GOLD, 0, 3.3, z0 - 0.24, o);
    box(1.1, 0.05, 0.05, GOLD, 0, 3.78, z0 - 0.24, o);
    cyl(0.2, 0.2, 0.02, GOLD, 0, 2.8, z0 - 0.24, o);
    sph(0.07, GOLD, 0, 3.85, z0 - 0.24, o);
    for (const s of [-1, 1]) {
      disc(0.18, GOLD, s * 0.52, 3.25, z0 - 0.25, { ...o, ry: Math.PI });
      for (const t of [-1, 1]) box(0.012, 0.48, 0.012, GOLD, s * 0.52 + t * 0.12, 3.5, z0 - 0.24, { ...o, rz: -t * s * 0.25 });
    }
    // the motto plaque (the words are a sign)
    box(5.4, 0.56, 0.05, '#2A1A10', 0, 4.7, z0 - 0.13, o);
    box(5.5, 0.04, 0.06, GOLD, 0, 4.99, z0 - 0.1, o);
    box(5.5, 0.04, 0.06, GOLD, 0, 4.41, z0 - 0.1, o);
    // two flags: a red one with a white crescent and star, and a navy banner with a gold emblem
    for (const x of [-5.8, 5.8]) {
      cyl(0.045, 0.045, 4.2, WOOD_DARK, x, 2.1, 9.9);
      sph(0.09, GOLD, x, 4.3, 9.9);
      box(0.9, 0.3, 0.9, WOOD_DARK, x, 0.15, 9.9);
    }
    {
      const cx = -5.8 + 0.95;
      box(1.9, 1.27, 0.04, '#C5161D', cx, 3.45, 9.9);
      disc(0.3, '#FFFFFF', cx - 0.25, 3.45, 9.87, { ry: Math.PI, unlit: true });
      disc(0.24, '#C5161D', cx - 0.15, 3.45, 9.865, { ry: Math.PI, unlit: true });
      disc(0.1, '#FFFFFF', cx + 0.12, 3.45, 9.87, { ry: Math.PI, unlit: true });
    }
    {
      const cx = 5.8 - 0.95;
      box(1.9, 1.27, 0.04, '#1F3566', cx, 3.45, 9.9);
      torus(0.3, 0.03, GOLD, cx, 3.45, 9.87, { ry: Math.PI });
      box(0.04, 0.5, 0.02, GOLD, cx, 3.45, 9.87);
      box(0.5, 0.04, 0.02, GOLD, cx, 3.62, 9.87);
      disc(0.09, GOLD, cx - 0.2, 3.5, 9.87, { ry: Math.PI });
      disc(0.09, GOLD, cx + 0.2, 3.5, 9.87, { ry: Math.PI });
    }
  }

  // ------------------------------------------------------------------------------------------------ the judge's dais and bench
  box(10.4, PY, 3.4, WOOD_DARK, 0, PY / 2, 9.3);
  box(10.4, 0.04, 0.2, GOLD, 0, PY + 0.02, 7.7);
  box(9.2, 0.03, 3.2, GREEN, 0, PY + 0.017, 9.3);
  {
    // the ramp in front of the dais: a slab that rises 0.5 m over 0.8 m, with the rug on it
    const ang = Math.atan2(PY, COURT_DAIS.ramp);
    const len = Math.hypot(PY, COURT_DAIS.ramp);
    const zc = COURT_DAIS.rect.minZ - COURT_DAIS.ramp / 2;
    box(10.4, 0.04, len, WOOD, 0, PY / 2 - 0.025, zc, { rx: ang });
    box(2.6, 0.03, len, GREEN, 0, PY / 2, zc, { rx: ang });
    // and the two side ramps
    const side = COURT_DAIS.sideRamp ?? 0;
    const sAng = Math.atan2(PY, side);
    const sLen = Math.hypot(PY, side);
    const depth = COURT_DAIS.rect.maxZ - COURT_DAIS.rect.minZ;
    const zm = (COURT_DAIS.rect.minZ + COURT_DAIS.rect.maxZ) / 2;
    for (const s of [-1, 1]) {
      box(sLen, 0.04, depth, WOOD, s * (5.2 + side / 2), PY / 2 - 0.025, zm, { rz: -s * sAng });
      box(0.06, 0.07, depth, GOLD, s * (5.2 + side + 0.01), 0.035, zm);
    }
  }
  pad(11.6, 1.6, 0, 7.0, 0.3);
  {
    const bz = 8.55;
    box(7.4, 1.2, 1.0, WOOD, 0, PY + 0.62, bz);
    box(7.6, 0.12, 1.2, WOOD_LIGHT, 0, PY + 1.26, bz);
    for (let i = -3; i <= 3; i += 1) box(0.95, 0.78, 0.05, WOOD_DARK, i * 1.02, PY + 0.62, bz - 0.53);
    box(7.6, 0.06, 0.06, GOLD, 0, PY + 1.0, bz - 0.55);
    box(1.76, 0.38, 0.03, GOLD, 0, PY + 0.78, bz - 0.56);
    box(1.7, 0.34, 0.035, CREAM, 0, PY + 0.78, bz - 0.57);
    // gavel and block, papers, microphone, water, a green lamp
    cyl(0.1, 0.12, 0.06, WOOD_DARK, -1.8, PY + 1.35, bz - 0.2);
    cyl(0.025, 0.025, 0.3, WOOD, -1.8, PY + 1.45, bz - 0.2, { rz: Math.PI / 2 });
    box(0.1, 0.1, 0.08, WOOD, -1.95, PY + 1.45, bz - 0.2);
    box(0.5, 0.03, 0.4, '#F4F1EA', -0.8, PY + 1.34, bz - 0.1);
    box(0.46, 0.03, 0.36, '#EDE7DA', -0.8, PY + 1.37, bz - 0.1);
    cyl(0.02, 0.02, 0.3, '#333333', 1.0, PY + 1.5, bz - 0.3);
    sph(0.04, '#333333', 1.0, PY + 1.66, bz - 0.3);
    cyl(0.05, 0.04, 0.2, '#E8F4FF', 2.9, PY + 1.42, bz - 0.2);
    cyl(0.08, 0.1, 0.03, GOLD, 2.4, PY + 1.36, bz - 0.1);
    cyl(0.012, 0.012, 0.3, GOLD, 2.4, PY + 1.52, bz - 0.1);
    box(0.3, 0.1, 0.2, GREEN, 2.4, PY + 1.72, bz - 0.1);
  }

  // ------------------------------------------------------------------------------------------------ furniture: clerk's desk, lawyers' tables
  const desk = (x: number, z: number, w: number, rot: number, top: string) => {
    const f = frame(x, 0, z, rot);
    f.box(w, 0.08, 1.0, top, 0, 0.84, 0);
    f.box(w - 0.15, 0.78, 0.9, WOOD, 0, 0.42, 0);
    f.box(w - 0.5, 0.5, 0.03, WOOD_DARK, 0, 0.52, 0.46);
    for (const s of [-1, 1]) f.box(0.14, 0.82, 0.96, WOOD_DARK, s * (w / 2 - 0.05), 0.42, 0);
    f.box(0.4, 0.03, 0.3, '#F4F1EA', -w * 0.25, 0.89, 0.05);
    f.box(0.36, 0.03, 0.3, '#EDE7DA', -w * 0.25, 0.92, 0.05);
    f.box(0.46, 0.015, 0.3, '#222222', w * 0.2, 0.885, 0.05);
    f.box(0.46, 0.3, 0.015, '#2A2F3A', w * 0.2, 1.03, 0.2, { rx: -0.25 });
    f.cyl(0.07, 0.09, 0.03, GOLD, w * 0.4, 0.9, -0.2);
    f.cyl(0.01, 0.01, 0.28, GOLD, w * 0.4, 1.04, -0.2);
    f.box(0.24, 0.08, 0.16, GREEN, w * 0.4, 1.2, -0.2);
    pad(w + 0.8, 1.7, x, z, 0.3);
  };
  desk(-3, 6.2, 3.2, Math.PI, WOOD_LIGHT);
  desk(-3.8, 3.7, 3.4, 0, '#7A5030');
  desk(3.8, 3.7, 3.4, 0, '#7A5030');

  // ------------------------------------------------------------------------------------------------ the witness stand
  {
    const wx = 6.7;
    const wz = 6.4;
    box(2.0, WY, 1.8, WOOD_DARK, wx, WY / 2, wz);
    // the short ramp up into the stand from its open back
    const ang = Math.atan2(WY, COURT_WITNESS_STAND.ramp);
    const len = Math.hypot(WY, COURT_WITNESS_STAND.ramp);
    box(2.0, 0.04, len, WOOD, wx, WY / 2 - 0.025, COURT_WITNESS_STAND.rect.maxZ + COURT_WITNESS_STAND.ramp / 2, { rx: -ang });
    box(1.8, 1.0, 0.1, WOOD, wx, WY + 0.5, 5.59);
    box(1.9, 0.08, 0.2, WOOD_LIGHT, wx, WY + 1.03, 5.59);
    for (const s of [-1, 1]) {
      box(0.1, 1.0, 1.7, WOOD, wx + s * 0.9, WY + 0.5, wz);
      box(0.18, 0.08, 1.8, WOOD_LIGHT, wx + s * 0.9, WY + 1.03, wz);
    }
    for (let i = -3; i <= 3; i += 1) box(0.04, 0.5, 0.04, WOOD_DARK, wx + i * 0.25, WY + 1.28, 5.59);
    cyl(0.015, 0.015, 0.4, '#333333', wx - 0.4, WY + 1.25, 5.9);
    sph(0.035, '#333333', wx - 0.4, WY + 1.46, 5.9);
    box(0.9, 0.03, 0.04, GOLD, wx, WY + 0.78, 5.53);
  }

  // ------------------------------------------------------------------------------------------------ balustrade with a swing gate
  {
    const z = 1.0;
    for (const [x0, x1] of [[-9.6, -0.7], [0.7, 9.6]] as const) {
      const len = x1 - x0;
      const cx = (x0 + x1) / 2;
      box(len, 0.1, 0.18, WOOD_LIGHT, cx, 1.06, z);
      box(len, 0.14, 0.12, WOOD, cx, 0.22, z);
      for (let x = x0 + 0.15; x < x1; x += 0.24) box(0.05, 0.9, 0.05, WOOD_DARK, x, 0.58, z);
      for (const x of [x0 + 0.05, x1 - 0.05]) {
        box(0.16, 1.14, 0.16, WOOD, x, 0.57, z);
        sph(0.1, GOLD, x, 1.2, z);
      }
    }
    // the two gate leaves stand a little open
    for (const [hinge, rot] of [[-0.7, 0.5], [0.7, 0.5 + Math.PI]] as const) {
      const g = frame(hinge, 0, z, rot);
      g.box(0.7, 0.86, 0.04, WOOD, 0.35, 0.5, 0);
      g.box(0.7, 0.07, 0.06, WOOD_LIGHT, 0.35, 1.0, 0);
      for (let i = 0; i < 4; i += 1) g.box(0.04, 0.5, 0.04, WOOD_DARK, 0.1 + i * 0.16, 0.62, 0);
    }
  }

  // ------------------------------------------------------------------------------------------------ chairs (one for every seat of the layout)
  const chair = (x: number, z: number, ry: number, o: { cushion: string; frame?: string; high?: boolean }) => {
    const y0 = groundHeight({ raised }, x, z);
    const f = frame(x, y0, z, ry);
    const fr = o.frame ?? WOOD;
    const bh = o.high ? 1.5 : 0.62;
    f.box(0.5, 0.05, 0.5, fr, 0, 0.42, 0);
    f.box(0.46, 0.08, 0.44, o.cushion, 0, 0.47, 0);
    f.box(0.52, bh, 0.05, fr, 0, 0.42 + bh / 2, -0.23);
    f.box(0.4, bh - 0.28, 0.04, o.cushion, 0, 0.44 + bh / 2, -0.2);
    if (o.high) {
      f.box(0.64, 0.1, 0.07, GOLD, 0, 0.44 + bh, -0.23);
      for (const s of [-1, 1]) {
        f.box(0.06, 0.05, 0.4, fr, s * 0.3, 0.72, 0);
        f.box(0.05, 0.3, 0.05, fr, s * 0.3, 0.55, 0.15);
      }
    }
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) f.box(0.045, 0.42, 0.045, WOOD_DARK, lx * 0.22, 0.21, lz * 0.21);
  };
  for (const seat of layout.seats) {
    const id = seat.id;
    const gy = groundHeight({ raised }, seat.x, seat.z);
    blob(0.5, seat.x, seat.z, 0.32, { y: gy > 0 ? gy + 0.04 : FLOOR_Y });
    if (id === 'judge') chair(seat.x, seat.z, seat.rot, { cushion: '#1F3E32', frame: WOOD_DARK, high: true });
    else if (id.startsWith('bench-') || id === 'clerk') chair(seat.x, seat.z, seat.rot, { cushion: GREEN });
    else if (id.startsWith('prosecution-') || id.startsWith('defence-')) chair(seat.x, seat.z, seat.rot, { cushion: '#1F3E32' });
    else if (id === 'witness-stand') chair(seat.x, seat.z, seat.rot, { cushion: '#6A2E2E' });
    else chair(seat.x, seat.z, seat.rot, { cushion: '#3A4A66' });
  }

  // ------------------------------------------------------------------------------------------------ bookcase, clock, notice board, plants, door
  {
    const x = -HX + 0.55;
    const o = { group: 'west' as const };
    box(0.5, 3.0, 4.0, WOOD_DARK, x, 1.5, 8.6, o);
    const cols = ['#7A2E2E', '#2F5A48', '#2E4A7A', '#8A6A2E', '#4A3A5A', '#C9B38A'];
    for (let r = 0; r < 5; r += 1) for (let i = 0; i < 20; i += 1) box(0.3, 0.38 + rnd() * 0.1, 0.07 + rnd() * 0.05, cols[Math.floor(rnd() * cols.length)]!, x + 0.14, 0.45 + r * 0.55, 6.95 + i * 0.17, o);
    // clock
    disc(0.4, '#F7F3E8', -HX + 0.2, 4.2, -3, { ry: Math.PI / 2, group: 'west' });
    torus(0.4, 0.04, GOLD, -HX + 0.2, 4.2, -3, { ry: Math.PI / 2, group: 'west' });
    box(0.03, 0.02, 0.28, '#222222', -HX + 0.25, 4.32, -3, o);
    box(0.03, 0.02, 0.2, '#222222', -HX + 0.25, 4.2, -2.9, o);
  }
  {
    const o = { group: 'east' as const };
    box(0.05, 1.0, 1.9, '#8A6A3A', HX - 0.12, 1.9, -8.7, o);
    for (const [z, c] of [[-9.4, '#F7F3E8'], [-8.9, '#EFE9D8'], [-8.4, '#F7F3E8'], [-8.0, '#EFE9D8']] as const) box(0.02, 0.45, 0.32, c, HX - 0.16, 1.9, z, o);
  }
  for (const [x, z, s] of [[HX - 0.9, 10.0, 1.1], [-HX + 0.9, -HZ + 1, 1.1], [HX - 0.9, -HZ + 1, 1.1]] as const) {
    blob(0.9 * s, x, z, 0.32);
    cyl(0.28 * s, 0.22 * s, 0.5 * s, '#C9B38A', x, 0.25 * s, z);
    for (let i = 0; i < 12; i += 1) {
      const a = rnd() * 6.28;
      const r = rnd() * 0.3 * s;
      sph(0.24 * s, i % 3 ? LEAF : LEAF_LIGHT, x + Math.cos(a) * r, (0.8 + rnd() * 1.1) * s, z + Math.sin(a) * r);
    }
  }
  {
    const side: Side = 'south';
    wallBox(side, 0, 1.8, 0.12, 3.0, 3.6, 0.24, CREAM);
    const g = onWall(side, 0, 0.12);
    torus(1.5, 0.09, CREAM, g.x, 3.6, g.z, { group: side }, Math.PI);
    wallBox(side, -0.72, 1.65, 0.2, 1.4, 3.3, 0.12, WOOD);
    wallBox(side, 0.72, 1.65, 0.2, 1.4, 3.3, 0.12, WOOD);
    for (const s of [-1, 1]) for (const y of [0.9, 2.45]) wallBox(side, s * 0.72, y, 0.28, 1.05, 1.1, 0.04, WOOD_LIGHT);
    for (const x of [-0.12, 0.12]) {
      const p = onWall(side, x, 0.32);
      sph(0.06, GOLD, p.x, 1.5, p.z, { group: side });
    }
    wallBox(side, 0, 4.4, 0.14, 2.4, 0.38, 0.06, '#2A1A10');
  }

  // ------------------------------------------------------------------------------------------------ ceiling: slab, coffers, pendant lamps
  box(2 * HX, 0.2, 2 * HZ, '#EFE6D3', 0, WALL_H + 0.1, 0, { group: 'ceiling' });
  for (const z of [-8.25, -2.75, 2.75, 8.25]) box(2 * HX, 0.3, 0.34, WOOD_DARK, 0, WALL_H - 0.15, z, { group: 'ceiling' });
  for (const x of [-5, 0, 5]) box(0.34, 0.28, 2 * HZ, WOOD_DARK, x, WALL_H - 0.14, 0, { group: 'ceiling' });
  for (const z of [-8.25, -2.75, 2.75, 8.25]) for (const x of [-5, 0, 5]) box(0.2, 0.06, 0.2, GOLD, x, WALL_H - 0.32, z, { group: 'ceiling' });
  const pendant = (x: number, z: number) => {
    const o = { group: 'ceiling' as const };
    const y = WALL_H - 1.6;
    cyl(0.02, 0.02, 1.4, '#6B5420', x, y + 0.8, z, o);
    cyl(0.2, 0.5, 0.35, GREEN, x, y, z, o);
    cyl(0.19, 0.49, 0.02, GOLD, x, y - 0.17, z, o);
    sph(0.12, WARM, x, y - 0.08, z, { ...o, unlit: true });
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [3.4, 3.4, 0.14], color: LIGHT });
  };
  for (const z of [-3.5, 0.5, 4.5]) for (const x of [-4, 4]) pendant(x, z);
  pendant(0, -6.8);
  pendant(0, 8.8);

  // ------------------------------------------------------------------------------------------------ painted shadow along the walls
  pad(2 * HX - 0.4, 1.3, 0, HZ - 0.55, 0.26);
  pad(2 * HX - 0.4, 1.3, 0, -HZ + 0.55, 0.26);
  pad(1.3, 2 * HZ - 0.4, -HX + 0.55, 0, 0.26);
  pad(1.3, 2 * HZ - 0.4, HX - 0.55, 0, 0.26);
  pad(8.0, 1.6, 0, 8.55, 0.3, { y: PY + 0.04 });
  pad(2.6, 2.2, 6.7, 6.4, 0.3, { y: WY + 0.04 });

  const signs: DecorSign[] = [
    { id: 'court-bench', x: 0, y: PY + 1.95, z: 8.0, within: 18 },
    { id: 'court-clerk', x: -3, y: 1.5, z: 6.2, within: 12 },
    { id: 'court-prosecution', x: -3.8, y: 1.5, z: 3.7, within: 12 },
    { id: 'court-defence', x: 3.8, y: 1.5, z: 3.7, within: 12 },
    { id: 'court-witness', x: 6.7, y: WY + 1.7, z: 5.5, within: 12 },
    { id: 'court-motto', x: 0, y: 4.7, z: HZ - 0.4, within: 22, group: 'north' },
    { id: 'court-door', x: 0, y: 4.4, z: -HZ + 0.5, within: 16, group: 'south' },
  ];

  return {
    venueId: 'courtroom',
    parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised,
    seatHeight: 0.5,
    signs,
    palette: { floor: '#6B4A30', wall: PLASTER, fog: '#CDBFA6' },
    fog: { near: 30, far: 70 },
    light: { sky: '#FFF1D8', ground: '#8A7A66', skyIntensity: 1.2, sun: '#FFE6BE', sunIntensity: 1.35 },
  };
}
