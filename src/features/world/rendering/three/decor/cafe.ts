import {
  CAFE_ARMCHAIRS,
  CAFE_CHESS,
  CAFE_COFFEE_TABLE,
  CAFE_COUNTER,
  CAFE_PLANTS,
  CAFE_SOFA,
  CAFE_TABLES,
} from '../../../engine/layouts/cafe.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import type { DecorSign, VenueDecor } from './types.ts';

/**
 * The café, dressed: warm oak floor, teal and cream tiles behind the counter, a brick wall and a lounge corner on the east, three shopfront windows on the west,
 * wood panelling with shelves, two menu boards and a neon sign behind the counter, four round window tables on rugs, a chess table, and a cosy layer on top:
 * picture galleries, a clock, fairy lights, hanging plants, window-sill pots, laptops, books and teapots on the tables, a cat on an armchair, jars and cakes on the counter.
 * Engine coordinates; the café is 14 m by 14 m, the entrance is at -z, the counter at +z. The seats are generated from the layout.
 */

const HX = 7;
const HZ = 7;
const WALL_H = 3.8;

const WOOD = '#A7774A';
const WOOD_DK = '#6E4A2C';
const CREAM = '#F1E6D2';
const TEAL = '#2F6B66';
const BRASS = '#C9A24A';
const BRICK = ['#A4523A', '#B5613F', '#93462F', '#BF7048'];
const DARK = '#26262B';
const GLOW = '#FFF3D8';
const CHAIR_COLORS = ['#C0756A', '#6AA79F', '#E8B84A', '#7A8FB5'];

export function buildCafeDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 31);
  const { rnd, surf, add, box, cyl, sph, torus, disc, blob, pad, onWall, wallBox, frame, framed, gallery, rug, fairy, plant, hangPlant } = k;
  const o = (g: Side) => ({ group: g });

  // ------------------------------------------------------------------------------------------------ floor: oak planks, teal and cream tiles behind the counter
  {
    const tones = ['#B98B5A', '#A97B4C', '#C49766', '#9E7144'];
    surf('wood');
    for (let i = 0; i < 28; i += 1) {
      let z = -HZ;
      while (z < HZ - 0.01) {
        const len = Math.min(1.6 + rnd() * 1.8, HZ - z);
        box(0.5, 0.03, len - 0.02, tones[Math.floor(rnd() * 4)]!, -HX + 0.25 + i * 0.5, 0.015, z + len / 2);
        z += len;
      }
    }
    surf('tile');
    for (let ix = 0; ix < 18; ix += 1) for (let iz = 0; iz < 4; iz += 1) box(0.5, 0.012, 0.5, (ix + iz) % 2 ? '#F4EEE2' : TEAL, -4.5 + ix * 0.5 + 0.25, 0.036, 4.6 + iz * 0.5 + 0.25);
    // the lounge rug and the door mat
    surf('fabric');
    box(3.0, 0.012, 2.6, '#3D5A66', 4.6, 0.034, -3.0);
    box(2.7, 0.014, 0.08, CREAM, 4.6, 0.044, -1.8);
    box(2.7, 0.014, 0.08, CREAM, 4.6, 0.044, -4.2);
    box(1.6, 0.012, 2.4, '#7A3B30', 0, 0.034, -6.0);
    // rugs under the window tables and the middle tables
    rug(-4.4, 0.8, 2.3, 2.9, '#7A3B30', '#E8D2A6');
    rug(-4.4, -2.6, 2.3, 2.9, TEAL, CREAM);
    rug(-1.4, -0.9, 2.1, 2.7, '#B5643C', CREAM);
    rug(1.6, -0.9, 2.1, 2.7, '#3E6FB0', CREAM);
    surf();
  }

  // ------------------------------------------------------------------------------------------------ walls: skirting, crown, brick, windows, doors, panelling
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    surf('wood');
    wallBox(side, 0, 0.08, 0.08, long, 0.16, 0.12, WOOD_DK);
    surf('plaster');
    wallBox(side, 0, WALL_H - 0.07, 0.07, long, 0.14, 0.14, '#FFF9EE');
    surf();
  }
  // east: exposed brick, bricks a metre long in four tones, a dark mortar line between the courses
  surf('brick');
  for (let r = 0; r < 17; r += 1) {
    const off = (r % 2) * 0.5;
    for (let z = -HZ - off; z < HZ; z += 1.0) {
      const a = Math.max(z, -HZ);
      const b = Math.min(z + 1.0, HZ);
      if (b - a < 0.05) continue;
      wallBox('east', (a + b) / 2, 0.14 + r * 0.2, 0.05, b - a - 0.02, 0.18, 0.1, BRICK[Math.floor(rnd() * 4)]!);
    }
    wallBox('east', 0, 0.24 + r * 0.2, 0.04, 2 * HZ, 0.02, 0.08, '#5A3A2A');
  }
  surf('plaster');
  wallBox('east', 0, WALL_H - 0.4, 0.06, 2 * HZ, 0.3, 0.12, '#FFF9EE');
  surf();

  /** A window: a lit pane, a dark frame with mullions, a sill. */
  const windowFrame = (side: Side, along: number, y: number, w: number, h: number, mullions: number) => {
    wallBox(side, along, y, 0.04, w, h, 0.04, GLOW, { unlit: true });
    wallBox(side, along, y + h / 2, 0.08, w + 0.14, 0.07, 0.1, DARK);
    wallBox(side, along, y - h / 2, 0.08, w + 0.14, 0.07, 0.1, DARK);
    for (const s of [-1, 1]) wallBox(side, along + (s * w) / 2, y, 0.08, 0.07, h, 0.1, DARK);
    for (let i = 1; i <= mullions; i += 1) wallBox(side, along - w / 2 + (w * i) / (mullions + 1), y, 0.08, 0.05, h, 0.08, DARK);
    wallBox(side, along, y - h / 2 - 0.05, 0.16, w + 0.3, 0.06, 0.26, '#EDE6D8');
  };
  // west: three big shopfront windows with slanting beams of sun and a warm patch on the floor
  for (const z of [-4.2, -0.3, 3.6]) {
    windowFrame('west', z, 1.9, 2.8, 2.5, 2);
    const top = onWall('west', z, 0.1);
    add({ shape: 'shaft', x: top.x, y: 3.1, z: top.z, size: [2.6, 3.1, 3.6, 0.14], color: '#FFE2B0', ry: top.facing, group: 'west' });
    const spot = onWall('west', z, 3.4);
    add({ shape: 'glow', x: spot.x, y: FLOOR_Y + 0.004, z: spot.z, size: [2.6, 3.4, 0.16], color: '#FFE2B0', ry: top.facing });
  }
  // south: the glass door with brass handle, two small windows, the "open" board
  {
    wallBox('south', 0, 1.1, 0.06, 1.7, 2.2, 0.12, DARK);
    wallBox('south', 0, 1.1, 0.1, 1.5, 2.1, 0.03, '#BFE4E8', { unlit: true });
    for (const s of [-1, 1]) wallBox('south', s * 0.76, 1.1, 0.12, 0.05, 2.1, 0.08, DARK);
    wallBox('south', 0, 1.1, 0.12, 0.05, 2.1, 0.08, DARK);
    wallBox('south', 0.55, 1.1, 0.18, 0.05, 0.4, 0.06, BRASS);
    for (const x of [-4.6, 4.6]) windowFrame('south', x, 1.9, 1.6, 1.5, 1);
    wallBox('south', 0, 2.55, 0.14, 1.4, 0.4, 0.04, TEAL);
    wallBox('south', 0, 2.55, 0.17, 1.2, 0.26, 0.02, GLOW, { unlit: true });
  }
  // north behind the counter: wood panelling, two shelves of cups and jars, menu boards, the neon, the kitchen door
  {
    surf('wood');
    wallBox('north', 0, 1.1, 0.05, 2 * HX, 2.2, 0.1, '#7A5233');
    for (let i = -6; i <= 6; i += 1) wallBox('north', i * 1.1, 1.1, 0.12, 0.05, 2.1, 0.03, WOOD_DK);
    surf();
    for (const y of [1.55, 2.0]) for (const s of [-1, 1]) wallBox('north', s * 4.7, y, 0.2, 2.2, 0.05, 0.3, '#5A3A22');
    for (const s of [-1, 1]) for (let i = 0; i < 6; i += 1) {
      const x = s * (3.7 + i * 0.36);
      const p = onWall('north', x, 0.24);
      cyl(0.07, 0.06, 0.12, ['#F7F3EA', '#E08A5C', '#6AA79F', '#F2C063'][i % 4]!, p.x, 1.575 + 0.06, p.z, o('north'));
      if (i % 2) cyl(0.08, 0.08, 0.2, '#D9D2C0', p.x, 2.025 + 0.1, p.z, o('north'));
      else cyl(0.06, 0.05, 0.1, '#F7F3EA', p.x, 2.025 + 0.05, p.z, o('north'));
    }
    for (const x of [-1.9, 1.9]) {
      wallBox('north', x, 2.75, 0.07, 2.35, 1.25, 0.04, WOOD_DK);
      wallBox('north', x, 2.75, 0.1, 2.2, 1.1, 0.02, '#26302C');
      for (const [i, w] of [0.9, 1.4, 1.2, 1.0].entries()) wallBox('north', x, 3.12 - i * 0.22, 0.12, w, 0.045, 0.01, '#F3EDE0', { unlit: true });
    }
    wallBox('north', 0, 3.1, 0.1, 1.5, 0.5, 0.04, '#101018');
    wallBox('north', 0, 3.1, 0.14, 1.1, 0.2, 0.02, '#FFB8D8', { unlit: true });
    add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 5.6, size: [3.4, 2.4, 0.1], color: '#FF9CCB' });
    wallBox('north', -5.6, 1.05, 0.08, 1.0, 2.1, 0.08, '#E5DAC4');
    wallBox('north', -5.6, 1.05, 0.14, 0.82, 1.9, 0.04, '#D5C7A8');
  }

  // ------------------------------------------------------------------------------------------------ ceiling: cream slab with dark beams, globe and dome pendants
  surf('plaster');
  box(2 * HX, 0.2, 2 * HZ, '#FBF5EA', 0, WALL_H + 0.1, 0, { group: 'ceiling' });
  surf('wood');
  for (let i = -3; i <= 3; i += 1) box(0.16, 0.2, 2 * HZ, WOOD_DK, i * 2.0, WALL_H - 0.1, 0, { group: 'ceiling' });
  surf();
  const globe = (x: number, z: number, drop: number) => {
    cyl(0.012, 0.012, drop, '#222222', x, WALL_H - drop / 2, z, { group: 'ceiling' });
    sph(0.14, '#FFF4D8', x, WALL_H - drop - 0.1, z, { unlit: true, group: 'ceiling' });
  };
  const dome = (x: number, z: number, drop: number, color: string) => {
    cyl(0.012, 0.012, drop, '#222222', x, WALL_H - drop / 2, z, { group: 'ceiling' });
    cyl(0.05, 0.28, 0.24, color, x, WALL_H - drop - 0.12, z, { group: 'ceiling' });
    sph(0.07, '#FFF4D8', x, WALL_H - drop - 0.2, z, { unlit: true, group: 'ceiling' });
  };
  for (let i = -3; i <= 3; i += 1) globe(i * 1.1, 5.1, 0.8 + (Math.abs(i) % 2) * 0.35);
  for (const [, x, z] of CAFE_TABLES) {
    dome(x, z, 1.2, TEAL);
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [2.4, 2.4, 0.12], color: '#FFE0A8' });
  }
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 4.6, size: [6.5, 2.2, 0.12], color: '#FFD9A0' });

  // ------------------------------------------------------------------------------------------------ counter, espresso machine, pastry case, jars
  {
    const cz = CAFE_COUNTER.z;
    surf('wood');
    box(8.0, 1.0, 1.2, '#7A5233', 0, 0.5, cz);
    for (let i = -9; i <= 9; i += 1) box(0.05, 0.9, 0.04, WOOD_DK, i * 0.42, 0.5, cz - 0.62);
    surf();
    box(8.2, 0.07, 1.4, '#F4F1EA', 0, 1.035, cz);
    box(8.2, 0.04, 1.42, BRASS, 0, 0.99, cz);
    box(0.95, 0.5, 0.55, '#C9CED6', -2.4, 1.33, 5.75);
    box(0.98, 0.12, 0.6, '#1D1F26', -2.4, 1.6, 5.75);
    for (const x of [-2.7, -2.1]) {
      cyl(0.04, 0.04, 0.14, '#222222', x, 1.2, 5.5);
      box(0.05, 0.05, 0.2, '#222222', x, 1.28, 5.42);
    }
    box(0.28, 0.5, 0.3, '#222831', -1.5, 1.35, 5.8);
    cyl(0.1, 0.13, 0.22, '#D8D8DC', -1.5, 1.7, 5.8);
    // the pastry case: a frame of thin bars round the cakes
    for (const [x, z] of [[0.62, 5.05], [2.38, 5.05], [0.62, 5.75], [2.38, 5.75]] as const) box(0.03, 0.5, 0.03, '#C9CED6', x, 1.35, z);
    box(1.8, 0.03, 0.7, '#D9EDF0', 1.5, 1.61, 5.4, { unlit: true });
    box(1.8, 0.04, 0.7, '#F4F1EA', 1.5, 1.12, 5.4);
    for (let i = 0; i < 5; i += 1) {
      cyl(0.14, 0.14, 0.1, ['#E8B07A', '#C0756A', '#F2D27A', '#7A4A2E', '#E8C4C4'][i]!, 0.95 + i * 0.32, 1.19, 5.4);
      sph(0.04, '#B3262E', 0.95 + i * 0.32, 1.27, 5.4);
    }
    cyl(0.18, 0.2, 0.03, '#F4F1EA', 2.9, 1.1, 5.45);
    cyl(0.02, 0.02, 0.16, '#F4F1EA', 2.9, 1.17, 5.45);
    cyl(0.2, 0.2, 0.03, '#F4F1EA', 2.9, 1.27, 5.45);
    for (let i = 0; i < 3; i += 1) sph(0.07, ['#E8B07A', '#C0756A', '#F2D27A'][i]!, 2.9 + (i - 1) * 0.1, 1.33, 5.45);
    box(0.34, 0.24, 0.02, '#1B1F2A', 3.4, 1.22, 5.3, { rx: -0.3 });
    box(0.2, 0.2, 0.04, '#333333', 3.4, 1.1, 5.45);
    cyl(0.09, 0.09, 0.2, '#D9EDF0', 3.75, 1.17, 5.2);
    for (let i = 0; i < 6; i += 1) cyl(0.045, 0.035, 0.08, '#F7F3EA', -0.5 + i * 0.12, 1.11, 5.35);
    for (const x of [-0.3, 0.1, 0.5]) cyl(0.05, 0.05, 0.3, '#E6E0D2', x, 1.2, 5.8);
    // coffee-bean jars, a cake dome, syrups, a stack of cups, a bell, a baguette basket
    for (let i = 0; i < 3; i += 1) {
      cyl(0.09, 0.09, 0.26, '#D9EDF0', 3.0 + i * 0.22, 1.2, 5.85);
      cyl(0.075, 0.075, 0.2, '#5A3A22', 3.0 + i * 0.22, 1.17, 5.85);
    }
    cyl(0.2, 0.22, 0.04, '#F7F3EA', 0.4, 1.09, 5.25);
    cyl(0.19, 0.19, 0.22, '#D9EDF0', 0.4, 1.22, 5.25, { unlit: true });
    sph(0.1, '#E8B07A', 0.4, 1.17, 5.25);
    sph(0.05, '#B3262E', 0.4, 1.27, 5.25);
    for (let i = 0; i < 4; i += 1) cyl(0.04, 0.03, 0.14, ['#C0392B', '#6B8E23', '#E8B84A', '#7A8FB5'][i]!, -3.2 + i * 0.1, 1.14, 5.9);
    for (let i = 0; i < 4; i += 1) cyl(0.045, 0.035, 0.08, '#F7F3EA', -3.4, 1.07 + i * 0.075 + 0.04, 5.2);
    cyl(0.04, 0.04, 0.02, BRASS, 2.4, 1.08, 5.1);
    sph(0.04, BRASS, 2.4, 1.12, 5.1);
    box(0.5, 0.18, 0.3, '#B5855A', -0.9, 1.15, 5.85);
    for (let i = 0; i < 3; i += 1) box(0.5, 0.09, 0.09, '#D9A25C', -0.9, 1.3, 5.75 + i * 0.1, { ry: 0.3 - i * 0.2 });
    blob(1.2, 0, 5.5, 0.3, { stretch: 4 });
    pad(8.6, 1.9, 0, 5.5, 0.28);
  }

  // ------------------------------------------------------------------------------------------------ the seats: one for every seat of the layout
  const stool = (x: number, z: number) => {
    cyl(0.2, 0.2, 0.05, '#2A2A2E', x, 0.42, z);
    cyl(0.19, 0.19, 0.06, '#C0756A', x, 0.475, z);
    cyl(0.03, 0.03, 0.4, '#222222', x, 0.2, z);
    torus(0.16, 0.012, '#222222', x, 0.2, z, { rx: Math.PI / 2 });
    for (let i = 0; i < 3; i += 1) box(0.04, 0.04, 0.3, '#222222', x + Math.sin(i * 2.09) * 0.12, 0.03, z + Math.cos(i * 2.09) * 0.12, { ry: i * 2.09 });
    blob(0.35, x, z, 0.3);
  };
  const chair = (x: number, z: number, rot: number, c: string) => {
    const f = frame(x, 0, z, rot);
    // the back stands 0.27 m behind the middle of the seat: a seated avatar's back must not go through it
    f.box(0.5, 0.05, 0.5, WOOD, 0, 0.42, 0, { surface: 'wood' });
    f.box(0.44, 0.06, 0.46, c, 0, 0.48, 0, { surface: 'fabric' });
    f.box(0.42, 0.34, 0.04, WOOD, 0, 0.78, -0.27, { surface: 'wood' });
    f.box(0.34, 0.2, 0.03, c, 0, 0.78, -0.245, { surface: 'fabric' });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) f.box(0.035, 0.41, 0.035, DARK, sx * 0.18, 0.205, sz * 0.2);
    for (const sx of [-1, 1]) f.box(0.035, 0.34, 0.035, DARK, sx * 0.18, 0.63, -0.26);
    blob(0.38, x, z, 0.3);
  };
  const armchair = (x: number, z: number, rot: number) => {
    const f = frame(x, 0, z, rot);
    surf('fabric');
    f.box(0.7, 0.28, 0.7, '#E8B84A', 0, 0.14, 0);
    f.box(0.5, 0.05, 0.5, '#D8A63A', 0, 0.42, 0);
    f.box(0.68, 0.14, 0.62, '#F0C85A', 0, 0.5, 0.04);
    f.box(0.7, 0.55, 0.16, '#E8B84A', 0, 0.62, -0.3);
    for (const s of [-1, 1]) f.box(0.12, 0.3, 0.6, '#D8A63A', s * 0.34, 0.55, 0);
    surf();
    blob(0.6, x, z, 0.3);
  };
  const sofaSeats = layout.seats.filter((s) => s.id.startsWith('sofa-'));
  for (const seat of layout.seats) {
    const id = seat.id;
    if (id.startsWith('stool-')) stool(seat.x, seat.z);
    else if (id.startsWith('arm-')) armchair(seat.x, seat.z, seat.rot);
    else if (id.startsWith('sofa-')) {
      const f = frame(seat.x, 0, seat.z, seat.rot);
      f.box(0.5, 0.05, 0.5, '#2A5E5A', 0, 0.42, 0, { surface: 'fabric' });
      f.box(0.95, 0.12, 0.9, '#3A8079', 0, 0.5, 0.03, { surface: 'fabric' });
      blob(0.45, seat.x, seat.z, 0.3);
    } else if (id.startsWith('game-')) chair(seat.x, seat.z, seat.rot, id === 'game-1' ? '#6AA79F' : '#E8B84A');
    else {
      const ti = CAFE_TABLES.findIndex(([p]) => id.startsWith(`${p}-`));
      chair(seat.x, seat.z, seat.rot, CHAIR_COLORS[ti < 0 ? 0 : ti]!);
    }
  }
  // the sofa itself, drawn once, round the two seats
  if (sofaSeats.length === 2) {
    const f = frame(CAFE_SOFA.x, 0, CAFE_SOFA.z, -Math.PI / 2);
    surf('fabric');
    f.box(2.0, 0.35, 0.9, TEAL, 0, 0.18, 0);
    f.box(2.0, 0.55, 0.2, TEAL, 0, 0.66, -0.35);
    for (const s of [-1, 1]) f.box(0.14, 0.3, 0.94, '#2A5E5A', s * 0.97, 0.5, -0.01);
    f.box(0.28, 0.28, 0.08, '#E8B84A', -0.45, 0.75, -0.18, { ry: 0.4 });
    f.box(0.28, 0.28, 0.08, '#E0735C', 0.45, 0.75, -0.18, { ry: -0.3 });
    // a plaid blanket over the arm, with a pillow
    f.box(1.2, 0.05, 0.5, '#B5643C', -0.1, 0.62, 0.1);
    f.box(0.18, 0.05, 0.52, CREAM, -0.1, 0.65, 0.1);
    f.box(0.22, 0.28, 0.08, '#C0756A', 0.4, 0.78, -0.2, { ry: 0.5 });
    surf();
    pad(1.4, 2.4, CAFE_SOFA.x, CAFE_SOFA.z, 0.28);
  }
  // the cat sleeping on the armchair
  {
    const c = CAFE_ARMCHAIRS[0];
    box(0.34, 0.13, 0.2, '#D9894A', c.x - 0.1, 0.64, c.z, { ry: 0.4 });
    sph(0.09, '#D9894A', c.x + 0.08, 0.69, c.z - 0.06);
    box(0.04, 0.05, 0.02, '#D9894A', c.x + 0.09, 0.77, c.z - 0.02);
    box(0.04, 0.05, 0.02, '#D9894A', c.x + 0.09, 0.77, c.z - 0.12);
    box(0.22, 0.04, 0.04, '#C77A3A', c.x - 0.34, 0.66, c.z + 0.08, { ry: 0.5 });
  }

  // ------------------------------------------------------------------------------------------------ tables: round tops, pedestals, cups, a flower, the little extras
  for (const [, x, z] of CAFE_TABLES) {
    cyl(0.48, 0.48, 0.04, '#F4EEE2', x, 0.74, z);
    cyl(0.04, 0.04, 0.72, DARK, x, 0.37, z);
    cyl(0.24, 0.26, 0.05, DARK, x, 0.045, z);
    cyl(0.045, 0.035, 0.08, '#F7F3EA', x - 0.12, 0.8, z - 0.1);
    cyl(0.045, 0.035, 0.08, '#E08A5C', x + 0.15, 0.8, z + 0.12);
    cyl(0.03, 0.03, 0.12, '#D9EDF0', x, 0.84, z);
    sph(0.04, '#E8607A', x, 0.9, z);
    box(0.07, 0.1, 0.05, CREAM, x + 0.18, 0.82, z - 0.12);
    cyl(0.03, 0.03, 0.09, '#D9D2C0', x - 0.2, 0.82, z + 0.1);
    blob(0.7, x, z, 0.26);
  }
  // laptop, books, teapot, a pastry plate, a little lamp
  {
    box(0.32, 0.015, 0.22, '#9AA0AA', -4.4, 0.77, 0.7);
    box(0.32, 0.21, 0.012, '#1B1F2A', -4.4, 0.88, 0.8, { rx: -0.25 });
    box(0.28, 0.17, 0.004, '#BFD9F2', -4.4, 0.88, 0.79, { rx: -0.25, unlit: true });
    for (const [x, z, n] of [[-4.1, 0.95, 3], [-4.2, -2.6, 4]] as const) {
      let h = 0;
      for (let i = 0; i < n; i += 1) {
        const t = 0.04 + rnd() * 0.03;
        box(0.26 - i * 0.012, t, 0.19, ['#C0756A', '#6AA79F', '#E8B84A', '#7A8FB5', '#B5643C'][Math.floor(rnd() * 5)]!, x + (rnd() - 0.5) * 0.03, 0.77 + h + t / 2, z, { ry: (rnd() - 0.5) * 0.4 });
        h += t;
      }
    }
    sph(0.07, '#F7F3EA', -4.65, 0.84, -2.45);
    cyl(0.03, 0.04, 0.03, '#F7F3EA', -4.65, 0.92, -2.45);
    box(0.06, 0.012, 0.012, '#F7F3EA', -4.56, 0.86, -2.45, { rz: 0.5 });
    cyl(0.04, 0.03, 0.12, '#F7E7B8', -1.4, 0.83, -0.9);
    cyl(0.07, 0.1, 0.12, '#F7E7B8', -1.4, 0.95, -0.9, { unlit: true });
    for (let i = 0; i < 3; i += 1) cyl(0.09, 0.08, 0.05, '#F7F3EA', 1.45, 0.8 + i * 0.05, -0.85);
    box(0.2, 0.04, 0.12, '#E8B07A', 1.7, 0.79, -0.7, { ry: 0.4 });
  }

  // ------------------------------------------------------------------------------------------------ lounge: coffee table, bookshelf, floor lamp, plants
  {
    const ct = CAFE_COFFEE_TABLE;
    box(1.0, 0.05, 0.6, WOOD_DK, ct.x, 0.4, ct.z, { surface: 'wood' });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) box(0.04, 0.38, 0.04, DARK, ct.x + sx * 0.42, 0.19, ct.z + sz * 0.24);
    cyl(0.045, 0.035, 0.08, '#F7F3EA', ct.x - 0.15, 0.46, ct.z);
    box(0.3, 0.03, 0.22, '#B54A3A', ct.x + 0.15, 0.44, ct.z);
    box(0.28, 0.03, 0.2, '#3E6FB0', ct.x + 0.15, 0.47, ct.z);
    blob(0.8, ct.x, ct.z, 0.22, { stretch: 1.4, ry: Math.PI / 2 });
    const p = onWall('east', -5.6, 0.35);
    box(0.4, 1.9, 1.5, '#7A5233', p.x, 0.95, p.z, { group: 'east', surface: 'wood' });
    for (let r = 0; r < 4; r += 1) for (let i = 0; i < 9; i += 1) box(0.1, 0.3 + rnd() * 0.08, 0.1, ['#C0756A', TEAL, '#E8B84A', '#7A8FB5', CREAM][Math.floor(rnd() * 5)]!, p.x - 0.05, 0.3 + r * 0.45, p.z - 0.65 + i * 0.16, { group: 'east' });
    cyl(0.02, 0.02, 1.5, '#222222', 6.3, 0.75, -5.8);
    cyl(0.2, 0.28, 0.3, '#F7E7B8', 6.3, 1.6, -5.8, { unlit: true });
    cyl(0.12, 0.12, 0.05, '#222222', 6.3, 0.045, -5.8);
    add({ shape: 'glow', x: 6.1, y: FLOOR_Y + 0.004, z: -5.6, size: [2.4, 2.4, 0.12], color: '#FFD9A0' });
  }
  for (const [x, z] of CAFE_PLANTS) plant(x, z, 1.0);

  // ------------------------------------------------------------------------------------------------ chess table
  {
    const c = CAFE_CHESS;
    box(0.9, 0.04, 0.9, DARK, c.x, 0.74, c.z);
    box(0.8, 0.012, 0.8, '#E8D2A6', c.x, 0.765, c.z);
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) if ((i + j) % 2) box(0.2, 0.014, 0.2, WOOD_DK, c.x - 0.3 + i * 0.2, 0.77, c.z - 0.3 + j * 0.2);
    cyl(0.04, 0.04, 0.72, DARK, c.x, 0.37, c.z);
    box(0.6, 0.05, 0.6, DARK, c.x, 0.045, c.z);
    for (let i = 0; i < 6; i += 1) cyl(0.025, 0.03, 0.1 + (i % 3) * 0.02, i % 2 ? '#F4EEE2' : '#2A2A2E', c.x - 0.25 + i * 0.1, 0.83, c.z + (i % 2 ? -0.15 : 0.1));
    blob(0.7, c.x, c.z, 0.26);
    // the board hangs on the brick (its face is 0.1 m out): nothing of it may sit in or flush with the bricks, or it tears on a phone
    wallBox('east', 3.0, 1.9, 0.14, 0.9, 0.7, 0.04, '#26302C');
    wallBox('east', 3.0, 1.9, 0.165, 0.8, 0.6, 0.02, '#2B3631');
    for (const [i, w] of [0.6, 0.5, 0.4].entries()) wallBox('east', 3.0, 2.1 - i * 0.16, 0.19, w, 0.04, 0.01, '#F3EDE0', { unlit: true });
    // a shelf of board games on the brick wall
    const g = onWall('east', 5.9, 0.2);
    box(0.35, 1.5, 1.0, '#7A5233', g.x, 0.75, g.z, { group: 'east' });
    for (let r = 0; r < 3; r += 1) for (let i = 0; i < 4; i += 1) box(0.22, 0.07, 0.28, ['#C0756A', '#3E6FB0', '#E8B84A', TEAL][(r + i) % 4]!, g.x - 0.03, 0.14 + r * 0.45 + i * 0.075, g.z - 0.2 + (i % 2) * 0.1, { group: 'east' });
  }

  // ------------------------------------------------------------------------------------------------ the cosy layer: pictures, clock, fairy lights, hanging plants, sill pots
  gallery('south', -2.4, 2.35, 3, 2, 0.12);
  gallery('south', 2.4, 2.35, 3, 2, 0.12);
  gallery('east', -3.0, 2.25, 3, 2, 0.17);
  framed('west', -2.25, 2.0, 0.5, 0.7, '#3B2A1E', 1, 0.12);
  framed('west', 1.65, 2.0, 0.5, 0.7, CREAM, 2, 0.12);
  framed('east', 0.4, 2.3, 0.8, 0.55, '#B5643C', 0, 0.17);
  framed('east', 1.5, 2.0, 0.45, 0.6, '#3B2A1E', 1, 0.17);
  {
    const p = onWall('east', 0.5, 0.17);
    disc(0.3, '#F7F3E8', p.x, 3.0, p.z, { ry: p.facing, group: 'east', unlit: true });
    torus(0.3, 0.03, DARK, p.x, 3.0, p.z, { ry: p.facing, group: 'east' });
    wallBox('east', 0.5, 3.08, 0.2, 0.02, 0.2, 0.01, '#222222');
    wallBox('east', 0.55, 3.0, 0.2, 0.15, 0.02, 0.01, '#222222');
  }
  fairy(-6.8, 3.4, -6.8, -6.8, 3.4, 6.8, 22, 0.28, 'west');
  fairy(-6.8, 3.5, 4.6, 6.8, 3.5, 4.6, 18, 0.3);
  fairy(-6.8, 3.55, -3.5, 6.8, 3.55, -4.2, 18, 0.3);
  fairy(6.8, 3.55, -4.2, -6.8, 3.55, 0.4, 20, 0.3);
  fairy(-6.8, 3.5, 6.8, 6.8, 3.5, 6.8, 18, 0.2, 'north');
  for (const z of [-5.4, -3.0, -1.5, 1.0, 2.4, 4.8]) hangPlant(-6.5, WALL_H - 0.05, z, 0.5 + ((((z * 7) % 3) + 3) % 3) * 0.15);
  hangPlant(4.7, WALL_H - 0.05, -3.0, 1.0);
  hangPlant(3.2, WALL_H - 0.05, -4.8, 0.7);
  hangPlant(6.1, WALL_H - 0.05, 1.0, 0.8);
  for (const z of [-4.2, -0.3, 3.6]) for (let i = 0; i < 5; i += 1) {
    const p = onWall('west', z + (i - 2) * 0.5, 0.2);
    cyl(0.05, 0.04, 0.08, ['#C0756A', '#F7F3EA', TEAL][i % 3]!, p.x, 0.68, p.z, o('west'));
    sph(0.06, '#3F7E4D', p.x, 0.78, p.z, o('west'));
  }
  // entrance: umbrella stand, an A-frame chalkboard, coat hooks
  cyl(0.14, 0.12, 0.5, '#26302C', -2.0, 0.25, -6.5);
  for (let i = 0; i < 3; i += 1) cyl(0.012, 0.012, 0.8, ['#C0756A', '#3E6FB0', '#222222'][i]!, -2.0 + (i - 1) * 0.05, 0.75, -6.5);
  box(0.55, 0.9, 0.035, '#26302C', 2.0, 0.45, -6.45, { rx: 0.18 });
  box(0.55, 0.9, 0.035, '#26302C', 2.0, 0.45, -6.15, { rx: -0.18 });
  for (const [i, w] of [0.3, 0.4, 0.38, 0.34].entries()) box(w, 0.04, 0.01, '#F3EDE0', 2.0, 0.78 - i * 0.14, -6.48, { unlit: true });
  wallBox('south', -5.7, 1.5, 0.1, 0.9, 0.05, 0.08, '#7A5233');
  for (let i = 0; i < 4; i += 1) wallBox('south', -5.7 - 0.35 + i * 0.23, 1.45, 0.14, 0.04, 0.06, 0.04, BRASS);
  wallBox('south', -5.82, 1.2, 0.14, 0.3, 0.5, 0.05, TEAL);
  wallBox('south', -5.35, 1.25, 0.14, 0.28, 0.4, 0.05, '#B5643C');
  blob(0.5, -2.0, -6.5, 0.3);

  // ------------------------------------------------------------------------------------------------ painted shade
  pad(2 * HX - 0.4, 1.0, 0, HZ - 0.5, 0.28);
  pad(2 * HX - 0.4, 1.0, 0, -HZ + 0.5, 0.26);
  pad(1.0, 2 * HZ - 0.4, -HX + 0.5, 0, 0.24);
  pad(1.0, 2 * HZ - 0.4, HX - 0.5, 0, 0.28);

  const signs: DecorSign[] = [
    { id: 'cafe-coffee', x: -1.9, y: 3.5, z: HZ - 0.3, within: 16, group: 'north' },
    { id: 'cafe-sweets', x: 1.9, y: 3.5, z: HZ - 0.3, within: 16, group: 'north' },
    { id: 'cafe-neon', x: 0, y: 3.45, z: HZ - 0.3, within: 18, group: 'north' },
    { id: 'cafe-open', x: 0, y: 2.9, z: -HZ + 0.3, within: 12, group: 'south' },
    { id: 'cafe-games', x: HX - 0.3, y: 2.35, z: 3.0, within: 12, group: 'east' },
    { id: 'cafe-today', x: 2.0, y: 1.2, z: -6.3, within: 9 },
  ];

  return {
    venueId: 'cafe',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised: [],
    seatHeight: 0.5,
    signs,
    palette: { floor: '#A97B4C', wall: CREAM, fog: '#2A2018' },
    fog: { near: 26, far: 60 },
    light: { sky: '#FFE9C8', ground: '#7A6048', skyIntensity: 1.25, sun: '#FFD9A0', sunIntensity: 0.9 },
    // wood grain, tile grout, plaster, brick and rug weave in the shader; the floor and walls darken where they meet; the polished floor catches a sheen at a glancing angle
    finish: { half: [HX, HZ], height: WALL_H, ao: 1, tileOrigin: [-4.5, 4.6], sheen: { color: '#FFD9A0', amount: 0.1 } },
  };
}
