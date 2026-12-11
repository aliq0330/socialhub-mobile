import {
  RESTAURANT_GAME_TABLE,
  RESTAURANT_HOST_STAND,
  RESTAURANT_OVEN,
  RESTAURANT_PASS,
  RESTAURANT_PLANTS,
  RESTAURANT_SIDEBOARD,
  RESTAURANT_TABLE,
  RESTAURANT_TABLES,
} from '../../../engine/layouts/restaurant.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import type { DecorSign, VenueDecor } from './types.ts';

/**
 * The restaurant, dressed: terracotta and cream checker floor with a burgundy runner, green wainscot and cream walls, three arched windows with burgundy drapes,
 * four clothed tables with their chairs, an open kitchen behind a pass counter (range with hood, prep table, shelves of plates, hanging pots, garlic and herbs, a brick pizza oven),
 * a wine rack, a mirror, the host stand and a waiters' sideboard, three chandeliers, and a cosy layer on top: picture galleries, a plate wall, garlands and fairy lights, hanging plants,
 * bread baskets, wine and candles on the tables, a card table with its own pendant lamp.
 * Engine coordinates; the restaurant is 18 m by 18 m, the entrance is at -z, the kitchen at +z. The seats are generated from the layout.
 */

const HX = 9;
const HZ = 9;
const WALL_H = 4.4;

const GREEN = '#2E4A3C';
const GREEN_DK = '#223A2E';
const CREAM = '#F3EAD7';
const WOOD = '#5A3A22';
const WOOD_LT = '#8A5B38';
const BRASS = '#C9A24A';
const TERRA = '#B8613F';
const LINEN = '#FAF6EC';
const BURGUNDY = '#8A2E3A';
const STEEL = '#C9CED6';
const GLOW = '#FFF1D2';
const STAIN = '#3B2A1E';

export function buildRestaurantDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 47);
  const { add, box, cyl, sph, torus, disc, blob, pad, onWall, wallBox, frame, framed, gallery, fairy, plant, hangPlant } = k;

  // ------------------------------------------------------------------------------------------------ floor: checker in the hall, dark tiles in the kitchen, the runner
  {
    box(2 * HX, 0.03, 13, TERRA, 0, 0.015, -2.5);
    for (let ix = 0; ix < 18; ix += 1) for (let iz = 0; iz < 13; iz += 1) if ((ix + iz) % 2) box(1.0, 0.012, 1.0, '#EADFC8', -HX + 0.5 + ix, 0.036, -HZ + 0.5 + iz);
    box(2 * HX, 0.03, 5.0, '#4A4A52', 0, 0.015, 6.5);
    box(2.2, 0.012, 15.4, '#7C2E2E', 0, 0.046, -1.4);
    for (const s of [-1, 1]) box(0.06, 0.012, 15.4, BRASS, s * 1.0, 0.054, -1.4);
  }

  // ------------------------------------------------------------------------------------------------ walls: wainscot with panels, chair rail, brass band, crown
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.08, 0.08, long, 0.16, 0.12, GREEN_DK);
    wallBox(side, 0, WALL_H - 0.07, 0.07, long, 0.14, 0.14, '#FFFFFF');
    wallBox(side, 0, 0.6, 0.05, long, 1.2, 0.1, GREEN);
    wallBox(side, 0, 1.22, 0.08, long, 0.07, 0.14, WOOD_LT);
    const n = Math.floor(long / 1.2);
    for (let i = 0; i < n; i += 1) wallBox(side, -long / 2 + (i + 0.5) * (long / n), 0.62, 0.1, long / n - 0.3, 0.8, 0.03, GREEN_DK);
    wallBox(side, 0, WALL_H - 0.5, 0.06, long, 0.07, 0.12, BRASS);
  }
  // west: three tall arched windows with burgundy drapes, a brass rod, slanting sun
  for (const z of [-5.2, -1.4, 2.4]) {
    wallBox('west', z, 2.35, 0.04, 1.6, 2.6, 0.04, GLOW, { unlit: true });
    const g = onWall('west', z, 0.05);
    disc(0.8, GLOW, g.x, 3.65, g.z, { ry: g.facing, unlit: true, group: 'west' }, Math.PI);
    torus(0.84, 0.05, STAIN, g.x, 3.65, g.z, { ry: g.facing, group: 'west' }, Math.PI);
    wallBox('west', z, 1.05, 0.08, 1.74, 0.07, 0.1, STAIN);
    for (const s of [-1, 1]) wallBox('west', z + s * 0.8, 2.35, 0.08, 0.07, 2.66, 0.1, STAIN);
    wallBox('west', z, 2.35, 0.08, 0.05, 2.66, 0.08, STAIN);
    wallBox('west', z, 2.0, 0.08, 1.6, 0.05, 0.08, STAIN);
    wallBox('west', z, 0.98, 0.16, 1.9, 0.06, 0.26, '#EDE6D8');
    for (const s of [-1, 1]) for (let i = 0; i < 4; i += 1) wallBox('west', z + s * (1.05 + i * 0.1), 2.6, 0.14 + (i % 2) * 0.03, 0.1, 3.6, 0.1, i % 2 ? '#8A2E3A' : '#722532');
    wallBox('west', z, 4.2, 0.18, 2.9, 0.05, 0.05, BRASS);
    const top = onWall('west', z, 0.1);
    add({ shape: 'shaft', x: top.x, y: 3.4, z: top.z, size: [1.7, 3.4, 4.4, 0.13], color: '#FFE0A8', ry: top.facing, group: 'west' });
    const spot = onWall('west', z, 3.6);
    add({ shape: 'glow', x: spot.x, y: FLOOR_Y + 0.004, z: spot.z, size: [2.2, 3.0, 0.16], color: '#FFE0A8', ry: top.facing });
  }
  // east: wine rack, big mirror, two pictures, a menu board by the door
  {
    const g = onWall('east', -4.0, 0.3);
    box(0.3, 2.8, 2.6, '#4A2E1C', g.x, 1.4, g.z, { group: 'east' });
    for (let r = 0; r < 6; r += 1) for (let i = 0; i < 6; i += 1) {
      cyl(0.045, 0.045, 0.3, ['#2A4A2A', '#3A2A2A', '#2A3A4A'][(r + i) % 3]!, g.x - 0.05, 0.3 + r * 0.42, g.z - 1.05 + i * 0.42, { rz: Math.PI / 2, group: 'east' });
      sph(0.045, '#DDD2B0', g.x - 0.2, 0.3 + r * 0.42, g.z - 1.05 + i * 0.42, { group: 'east' });
    }
    wallBox('east', 1.2, 2.3, 0.07, 2.4, 2.0, 0.05, BRASS);
    wallBox('east', 1.2, 2.3, 0.1, 2.2, 1.8, 0.03, '#BFD4D8', { unlit: true });
    for (const [z, w, h, c] of [[4.4, 0.9, 1.1, '#C0755A'], [6.0, 0.7, 0.9, '#6AA79F']] as const) {
      wallBox('east', z, 2.6, 0.06, w + 0.12, h + 0.12, 0.05, BRASS);
      wallBox('east', z, 2.6, 0.09, w, h, 0.03, c);
    }
    wallBox('east', -7.7, 2.2, 0.07, 1.6, 1.3, 0.04, BRASS);
    wallBox('east', -7.7, 2.2, 0.1, 1.5, 1.2, 0.03, GREEN_DK);
    for (const [i, w] of [1.0, 1.1, 1.2, 1.0, 1.1].entries()) wallBox('east', -7.7, 2.65 - i * 0.2, 0.12, w, 0.045, 0.01, '#F3E4B8', { unlit: true });
    wallBox('east', -6.5, 1.8, 0.06, 0.8, 0.6, 0.04, GREEN_DK);
    wallBox('east', -6.5, 1.8, 0.09, 0.72, 0.52, 0.03, GREEN_DK);
    for (const [i, w] of [0.5, 0.55, 0.45].entries()) wallBox('east', -6.5, 1.95 - i * 0.14, 0.11, w, 0.04, 0.01, '#F3E4B8', { unlit: true });
  }
  // south: double doors, "welcome" board, two windows
  {
    wallBox('south', 0, 1.3, 0.06, 2.4, 2.6, 0.12, STAIN);
    for (const s of [-1, 1]) {
      wallBox('south', s * 0.56, 1.25, 0.14, 1.0, 2.4, 0.05, '#4A3322');
      wallBox('south', s * 0.56, 1.7, 0.18, 0.7, 1.0, 0.03, '#BFE4E8', { unlit: true });
      wallBox('south', s * 0.56, 0.5, 0.18, 0.7, 0.6, 0.03, STAIN);
    }
    wallBox('south', 0, 2.8, 0.07, 2.8, 0.16, 0.14, BRASS);
    for (const x of [-0.08, 0.08]) wallBox('south', x, 1.2, 0.24, 0.04, 0.4, 0.04, BRASS);
    wallBox('south', 0, 3.3, 0.1, 1.8, 0.45, 0.04, GREEN_DK);
    wallBox('south', 0, 3.3, 0.13, 1.4, 0.16, 0.02, '#F3E4B8', { unlit: true });
    for (const x of [-5.5, 5.5]) {
      wallBox('south', x, 2.1, 0.04, 1.4, 1.8, 0.04, GLOW, { unlit: true });
      wallBox('south', x, 3.0, 0.08, 1.54, 0.07, 0.1, STAIN);
      wallBox('south', x, 1.2, 0.08, 1.54, 0.07, 0.1, STAIN);
      for (const s of [-1, 1]) wallBox('south', x + s * 0.7, 2.1, 0.08, 0.07, 1.8, 0.1, STAIN);
      wallBox('south', x, 2.1, 0.08, 0.05, 1.8, 0.08, STAIN);
    }
  }

  // ------------------------------------------------------------------------------------------------ the open kitchen behind the pass counter
  {
    const pz = RESTAURANT_PASS.z;
    box(6.0, 1.0, 1.2, '#3C3C42', 0, 0.5, pz);
    box(6.2, 0.06, 1.4, STEEL, 0, 1.03, pz);
    box(6.0, 0.4, 0.04, '#E9E3D3', 0, 0.9, pz - 0.62);
    for (let i = -6; i <= 6; i += 1) box(0.04, 0.9, 0.03, '#2A2A30', i * 0.46, 0.5, pz - 0.6);
    for (const x of [-1.8, 0, 1.8]) {
      cyl(0.012, 0.012, 1.2, '#999999', x, 2.3, pz);
      cyl(0.1, 0.2, 0.2, BRASS, x, 1.65, pz);
      sph(0.06, '#FFB060', x, 1.6, pz, { unlit: true });
      add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z: pz - 1.1, size: [1.6, 1.6, 0.14], color: '#FF9A50' });
    }
    for (const x of [-2.1, -0.4, 1.3, 2.4]) {
      cyl(0.16, 0.14, 0.02, '#FFFFFF', x, 1.08, 6.95);
      sph(0.07, ['#C0392B', '#6B8E23', '#E8B84A', '#8B4513'][(Math.abs(Math.round(x * 7))) & 3]!, x, 1.14, 6.95);
    }
    // the back wall: stainless splashback, range with its hood, prep table, shelves, plates, hanging pots
    box(2 * HX, 2.4, 0.1, STEEL, 0, 1.9, HZ - 0.1);
    box(1.9, 1.0, 0.8, '#43434B', -4.7, 0.5, 8.5);
    for (let i = 0; i < 4; i += 1) cyl(0.16, 0.16, 0.03, '#222222', -5.2 + (i % 2) * 0.55, 1.02, 8.3 + Math.floor(i / 2) * 0.4);
    cyl(0.2, 0.2, 0.18, STEEL, -4.9, 1.13, 8.3);
    cyl(0.19, 0.17, 0.1, '#7A3030', -4.35, 1.1, 8.3);
    box(1.9, 0.5, 0.95, '#B6BCC6', -4.7, 3.1, 8.45);
    box(0.5, 1.0, 0.5, '#B6BCC6', -4.7, 3.85, 8.6);
    box(2.4, 1.0, 0.8, '#43434B', -1.7, 0.5, 8.5);
    box(2.5, 0.05, 0.9, STEEL, -1.7, 1.03, 8.5);
    for (const x of [-2.4, -1.7, -1.0]) cyl(0.07, 0.07, 0.1, '#222222', x, 1.1, 8.4);
    box(0.6, 0.03, 0.4, '#C58B5C', -1.7, 1.07, 8.6);
    for (const y of [2.1, 2.7]) box(3.4, 0.05, 0.35, '#7A5233', 0.8, y, 8.8);
    for (let i = 0; i < 8; i += 1) for (const y of [2.2, 2.8]) cyl(0.16, 0.16, 0.03, i % 2 ? '#F4F1EA' : '#6AA79F', -0.7 + i * 0.4, y, 8.72, { rx: Math.PI / 2 });
    box(3.6, 0.03, 0.03, '#555555', 0.8, 3.7, 8.6);
    for (let i = 0; i < 6; i += 1) {
      const x = -0.7 + i * 0.6;
      cyl(0.11 + (i % 2) * 0.03, 0.1, 0.12, '#B5651D', x, 3.45, 8.6);
      box(0.22, 0.02, 0.02, '#B5651D', x + 0.14, 3.5, 8.6);
    }
    // garlic and pepper strings, herb bunches, jars on the shelf, loaves, cutting boards, herb pots on the pass
    for (let i = 0; i < 6; i += 1) {
      const x = -0.4 + i * 0.6;
      cyl(0.006, 0.006, 0.3, '#8A6A3A', x, 3.5, 8.45);
      for (let n = 0; n < 4; n += 1) sph(0.05, i % 2 ? '#F1E6D2' : '#C0392B', x + (n % 2) * 0.02, 3.35 - n * 0.07, 8.45);
    }
    for (let i = 0; i < 4; i += 1) {
      const x = -0.2 + i * 0.9;
      cyl(0.004, 0.004, 0.2, '#8A6A3A', x, 3.62, 8.3);
      cyl(0.01, 0.06, 0.26, '#6C8E4E', x, 3.4, 8.3, { rz: 0.06 });
    }
    for (let i = 0; i < 6; i += 1) cyl(0.05, 0.05, 0.17, ['#C9A24A', '#6B8E23', '#B5651D'][i % 3]!, 1.4 + i * 0.18, 2.2, 8.7);
    box(0.5, 0.04, 0.3, '#C58B5C', -2.2, 1.07, 8.7);
    for (let i = 0; i < 3; i += 1) sph(0.07, ['#C0392B', '#E8B84A', '#6B8E23'][i]!, -2.35 + i * 0.12, 1.13, 8.7);
    box(0.6, 0.04, 0.3, '#C58B5C', -3.2, 1.07, 8.7);
    for (let i = 0; i < 3; i += 1) sph(0.08, '#D9A25C', -3.35 + i * 0.13, 1.13, 8.7);
    for (let i = 0; i < 4; i += 1) {
      const x = -2.6 + i * 1.4;
      cyl(0.07, 0.06, 0.09, '#B8613F', x, 1.1, 6.62);
      sph(0.08, '#3F7E4D', x, 1.2, 6.62);
    }
    // the pizza oven: brick base, dome, mouth with a fire, chimney
    const ox = RESTAURANT_OVEN.x;
    box(2.0, 0.9, 1.6, '#8A4A32', ox, 0.45, 8.0);
    sph(1.0, '#A4523A', ox, 1.0, 8.0);
    box(0.8, 0.6, 0.3, '#15100C', ox, 1.1, 7.15);
    sph(0.28, '#FF8A30', ox, 1.0, 7.2, { unlit: true });
    add({ shape: 'glow', x: ox, y: FLOOR_Y + 0.004, z: 6.4, size: [3.2, 2.4, 0.2], color: '#FF8A30' });
    cyl(0.18, 0.2, 1.4, '#6B3A2A', ox, 2.4, 8.2);
    // baskets of vegetables and a stack of firewood
    for (let i = 0; i < 3; i += 1) {
      box(0.5, 0.3, 0.4, '#B5855A', 5.6 + i * 0.52, 0.15, 8.4);
      for (let n = 0; n < 5; n += 1) sph(0.09, ['#C0392B', '#6B8E23', '#E8B84A'][i]!, 5.45 + i * 0.52 + (n % 3) * 0.11, 0.33, 8.3 + (n > 2 ? 0.12 : 0));
    }
    for (let r = 0; r < 3; r += 1) for (let i = 0; i < 3 - r; i += 1) cyl(0.06, 0.06, 0.4, '#8A5B38', 5.05 + i * 0.13 + r * 0.065, 0.07 + r * 0.11, 8.65, { rx: Math.PI / 2 });
    wallBox('north', 0, 3.2, 0.1, 1.4, 0.34, 0.04, GREEN_DK);
    wallBox('north', 0, 3.2, 0.13, 1.1, 0.14, 0.02, '#F3E4B8', { unlit: true });
    pad(6.4, 2.4, 0, 7.0, 0.3);
    pad(4.0, 1.4, -3.2, 8.5, 0.3);
    pad(2.4, 2.4, ox, 8.0, 0.3);
  }

  // ------------------------------------------------------------------------------------------------ chairs and tables
  const chair = (x: number, z: number, rot: number) => {
    const f = frame(x, 0, z, rot);
    // the back stands 0.27 m behind the middle of the seat: a seated avatar's back must not go through it
    f.box(0.5, 0.05, 0.5, WOOD, 0, 0.42, 0);
    f.cyl(0.2, 0.2, 0.05, BURGUNDY, 0, 0.48, 0);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) f.box(0.035, 0.4, 0.035, WOOD, sx * 0.17, 0.2, sz * 0.19);
    for (const sx of [-1, 1]) f.box(0.035, 0.5, 0.035, WOOD, sx * 0.17, 0.68, -0.26);
    f.box(0.38, 0.05, 0.03, WOOD, 0, 0.78, -0.27);
    f.box(0.36, 0.05, 0.03, WOOD, 0, 0.9, -0.27);
    f.box(0.3, 0.13, 0.02, WOOD, 0, 0.84, -0.27);
    blob(0.38, x, z, 0.3);
  };
  for (const seat of layout.seats) chair(seat.x, seat.z, seat.rot);

  for (const [, x, z] of RESTAURANT_TABLES) {
    const { w, d } = RESTAURANT_TABLE;
    box(w, 0.05, d, WOOD, x, 0.74, z);
    box(w + 0.1, 0.02, d + 0.1, LINEN, x, 0.775, z);
    for (const s of [-1, 1]) box(w + 0.1, 0.22, 0.02, LINEN, x, 0.66, z + s * (d / 2 + 0.05));
    for (const s of [-1, 1]) box(0.08, 0.72, 0.08, '#2A1A10', x + s * (w / 2 - 0.15), 0.36, z);
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const px = x + s * 0.5;
      const pz = z + t * 0.28;
      cyl(0.12, 0.1, 0.02, '#FFFFFF', px, 0.795, pz);
      box(0.1, 0.01, 0.1, BURGUNDY, px, 0.81, pz);
      cyl(0.03, 0.025, 0.1, '#DDEFF2', px + 0.15, 0.85, pz + t * 0.06);
    }
    cyl(0.03, 0.03, 0.12, '#F6EFD8', x - 0.1, 0.85, z);
    sph(0.018, '#FFD27A', x - 0.1, 0.93, z, { unlit: true });
    cyl(0.03, 0.04, 0.14, '#6AA79F', x + 0.15, 0.86, z);
    sph(0.05, '#E8607A', x + 0.15, 0.97, z);
    sph(0.04, '#F2C063', x + 0.19, 0.95, z);
    // bread basket, a bottle of wine, a water carafe, salt and pepper
    cyl(0.12, 0.1, 0.06, '#B5855A', x + 0.05, 0.83, z + 0.25);
    for (let i = 0; i < 3; i += 1) sph(0.05, '#D9A25C', x - 0.03 + i * 0.07, 0.88, z + 0.25 + (i % 2) * 0.03);
    cyl(0.04, 0.04, 0.2, '#1F3A24', x - 0.32, 0.9, z - 0.15);
    cyl(0.015, 0.02, 0.1, '#1F3A24', x - 0.32, 1.06, z - 0.15);
    cyl(0.045, 0.05, 0.17, '#D9EDF0', x + 0.35, 0.87, z - 0.1);
    box(0.07, 0.1, 0.05, '#F1E6D2', x + 0.55, 0.83, z + 0.05);
    cyl(0.02, 0.02, 0.07, '#D9D2C0', x + 0.62, 0.82, z + 0.12);
    cyl(0.02, 0.02, 0.07, '#2A2A2E', x + 0.66, 0.82, z + 0.12);
    add({ shape: 'glow', x: x - 0.1, y: FLOOR_Y + 0.004, z, size: [3.6, 2.6, 0.1], color: '#FFD27A' });
    pad(w + 0.7, d + 1.8, x, z, 0.22);
  }
  // an ice bucket stand by table B
  cyl(0.012, 0.012, 0.7, '#555555', 2.6, 0.35, 0.3);
  cyl(0.1, 0.07, 0.2, STEEL, 2.6, 0.8, 0.3);
  for (const dx of [-0.03, 0.04]) cyl(0.03, 0.03, 0.2, '#1F3A24', 2.6 + dx, 0.98, 0.3);

  // ------------------------------------------------------------------------------------------------ host stand, coat rack, plants, the waiters' sideboard
  {
    const hz = RESTAURANT_HOST_STAND.z;
    box(0.9, 1.1, 0.5, STAIN, 0, 0.55, hz);
    box(1.0, 0.06, 0.6, WOOD_LT, 0, 1.13, hz);
    box(0.5, 0.03, 0.4, '#F4F1EA', -0.1, 1.17, hz);
    box(0.3, 0.03, 0.22, '#222222', 0.2, 1.2, hz + 0.05);
    cyl(0.015, 0.015, 0.35, BRASS, 0.38, 1.33, hz);
    cyl(0.09, 0.12, 0.12, GREEN, 0.38, 1.55, hz, { unlit: true });
    for (let i = 0; i < 8; i += 1) sph(0.05, ['#E8607A', '#F2C063', '#FFFFFF', '#C0756A'][i % 4]!, -0.2 + (i % 4) * 0.07, 1.3 + (i > 3 ? 0.08 : 0), hz + ((i * 3) % 4) * 0.03);
    box(0.6, 0.16, 0.02, GREEN, 0, 1.5, hz + 0.28);
    box(0.48, 0.06, 0.01, '#F3E4B8', 0, 1.5, hz + 0.29, { unlit: true });
    for (let i = 0; i < 5; i += 1) cyl(0.012, 0.012, 1.7, '#222222', -7.8 + i * 0.3, 0.85, -8.5);
    const c = onWall('south', 7.4, 0.3);
    cyl(0.02, 0.02, 1.8, '#222222', c.x, 0.9, c.z, { group: 'south' });
    box(0.45, 0.9, 0.05, '#7A3B30', c.x + 0.2, 1.25, c.z, { group: 'south' });
    blob(0.8, 0, hz, 0.3, { stretch: 1.4 });
    // the waiters' sideboard on the west wall
    const s = RESTAURANT_SIDEBOARD;
    box(0.5, 0.9, 1.5, '#4A2E1C', s.x, 0.45, s.z, { group: 'west' });
    box(0.55, 0.05, 1.6, '#6B4128', s.x, 0.93, s.z, { group: 'west' });
    for (let i = 0; i < 5; i += 1) cyl(0.13, 0.12, 0.025, '#FFFFFF', s.x, 0.97 + i * 0.027, s.z - 0.55, { group: 'west' });
    for (let i = 0; i < 5; i += 1) cyl(0.03, 0.025, 0.1, '#DDEFF2', s.x, 1.03, s.z - 0.15 + i * 0.1, { group: 'west' });
    cyl(0.05, 0.06, 0.2, '#D9EDF0', s.x + 0.05, 1.07, s.z + 0.5, { group: 'west' });
    cyl(0.03, 0.04, 0.12, '#F7E7B8', s.x, 1.0, s.z + 0.25, { group: 'west' });
    cyl(0.07, 0.1, 0.12, '#F7E7B8', s.x, 1.12, s.z + 0.25, { unlit: true, group: 'west' });
    box(0.3, 0.04, 1.4, '#6B4128', s.x + 0.1, 1.38, s.z, { group: 'west' });
    for (let i = 0; i < 6; i += 1) box(0.2, 0.28, 0.08, ['#F1E6D2', '#B8613F', GREEN_DK][i % 3]!, s.x + 0.1, 1.55, s.z - 0.6 + i * 0.2, { group: 'west' });
    pad(1.5, 2.2, s.x + 0.2, s.z, 0.26);
  }
  for (const [x, z] of RESTAURANT_PLANTS) plant(x, z, 1.1);

  // ------------------------------------------------------------------------------------------------ the card table
  {
    const g = RESTAURANT_GAME_TABLE;
    cyl(0.55, 0.55, 0.05, GREEN, g.x, 0.74, g.z);
    cyl(0.05, 0.05, 0.72, '#2A1A10', g.x, 0.37, g.z);
    cyl(0.3, 0.3, 0.05, '#2A1A10', g.x, 0.045, g.z);
    for (let i = 0; i < 5; i += 1) box(0.12, 0.004, 0.17, '#FFFFFF', g.x - 0.2 + i * 0.1, 0.77, g.z + (i % 2) * 0.05, { ry: i * 0.3 - 0.4 });
    for (let i = 0; i < 3; i += 1) cyl(0.04, 0.04, 0.02, ['#B3262E', '#222222', '#E8B84A'][i]!, g.x + 0.2 + i * 0.07, 0.78, g.z - 0.2);
    blob(0.75, g.x, g.z, 0.26);
    cyl(0.012, 0.012, 1.7, '#222222', g.x, WALL_H - 0.85, g.z, { group: 'ceiling' });
    cyl(0.05, 0.28, 0.24, GREEN, g.x, WALL_H - 1.72, g.z, { group: 'ceiling' });
    sph(0.07, '#FFF4D8', g.x, WALL_H - 1.8, g.z, { unlit: true, group: 'ceiling' });
    add({ shape: 'glow', x: g.x, y: FLOOR_Y + 0.004, z: g.z, size: [2.8, 2.8, 0.16], color: '#FFD27A' });
  }

  // ------------------------------------------------------------------------------------------------ sconces, ceiling coffers, chandeliers
  for (const [side, z] of [['west', -3.3], ['west', 0.5], ['west', 4.3], ['east', -2.0], ['east', 3.0], ['east', 6.3]] as const) {
    wallBox(side, z, 2.9, 0.2, 0.06, 0.22, 0.1, BRASS);
    const p = onWall(side, z, 0.25);
    sph(0.07, '#FFF0C8', p.x, 3.06, p.z, { unlit: true, group: side });
  }
  box(2 * HX, 0.2, 2 * HZ, '#F7F0E1', 0, WALL_H + 0.1, 0, { group: 'ceiling' });
  for (let i = -2; i <= 2; i += 1) box(0.3, 0.22, 2 * HZ, WOOD, i * 2.0, WALL_H - 0.11, 0, { group: 'ceiling' });
  for (const z of [-6, 0, 6]) box(2 * HX, 0.22, 0.3, WOOD, 0, WALL_H - 0.11, z, { group: 'ceiling' });
  for (const [x, z] of [[0, -4.5], [0, 1.0], [0, 5.0]] as const) {
    const o = { group: 'ceiling' as const };
    cyl(0.015, 0.015, 1.1, '#222222', x, WALL_H - 0.55, z, o);
    torus(0.6, 0.025, '#2A1F18', x, WALL_H - 1.2, z, { rx: Math.PI / 2, group: 'ceiling' });
    torus(0.35, 0.02, '#2A1F18', x, WALL_H - 1.05, z, { rx: Math.PI / 2, group: 'ceiling' });
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      cyl(0.015, 0.015, 0.14, '#F6EFD8', x + Math.cos(a) * 0.6, WALL_H - 1.1, z + Math.sin(a) * 0.6, o);
      sph(0.025, '#FFD27A', x + Math.cos(a) * 0.6, WALL_H - 1.0, z + Math.sin(a) * 0.6, { unlit: true, group: 'ceiling' });
    }
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [4.6, 4.6, 0.1], color: '#FFD9A0' });
  }

  // ------------------------------------------------------------------------------------------------ the cosy layer: pictures, plate wall, garlands, fairy lights, hanging plants, sills
  gallery('south', -2.9, 2.2, 2, 2, 0.12);
  gallery('south', 2.9, 2.2, 2, 2, 0.12);
  framed('west', -3.0, 1.95, 0.5, 0.7, STAIN, 1, 0.12);
  framed('west', 0.6, 1.95, 0.5, 0.7, '#B5643C', 2, 0.12);
  gallery('west', 5.4, 2.2, 3, 2, 0.12);
  gallery('east', -1.4, 2.2, 1, 2, 0.12);
  framed('east', 3.0, 2.0, 0.5, 0.7, STAIN, 0, 0.12);
  framed('east', 7.8, 2.4, 0.6, 0.8, '#B5643C', 1, 0.12);
  for (const [dz, dy, r, c] of [[0, 2.2, 0.2, '#F4F1EA'], [-0.45, 2.45, 0.15, '#6AA79F'], [0.45, 2.45, 0.15, '#B8613F'], [-0.4, 1.95, 0.13, '#E8B84A'], [0.4, 1.95, 0.13, '#F4F1EA'], [0, 2.75, 0.13, '#3E6FB0'], [-0.85, 2.2, 0.12, '#F4F1EA'], [0.85, 2.2, 0.12, '#6AA79F']] as const) {
    const p = onWall('east', 5.0 + dz, 0.14);
    cyl(r, r, 0.03, c, p.x, dy, p.z, { rz: Math.PI / 2, group: 'east' });
    cyl(r * 0.6, r * 0.6, 0.034, '#FFFFFF', p.x - 0.002, dy, p.z, { rz: Math.PI / 2, group: 'east' });
  }
  for (let i = 0; i <= 44; i += 1) {
    const z = -8.6 + i * 0.39;
    const y = 3.95 + Math.sin(i * 0.9) * 0.1;
    sph(0.09, i % 3 ? '#3F7E4D' : '#56995F', HX - 0.15, y, z, { group: 'east' });
    if (i % 4 === 0) sph(0.05, ['#E8607A', '#F2C063', '#FFFFFF'][(i / 4) % 3]!, HX - 0.2, y - 0.07, z, { group: 'east' });
  }
  for (let i = 0; i <= 22; i += 1) sph(0.08, i % 3 ? '#3F7E4D' : '#56995F', -3.2 + i * 0.29, 3.8 + Math.sin(i * 0.8) * 0.08, -HZ + 0.15, { group: 'south' });
  for (const z of [-6, 0, 6]) fairy(-8.6, 4.0, z, 8.6, 4.0, z, 24, 0.35);
  fairy(-8.7, 3.6, -8.6, -8.7, 3.6, 5.6, 22, 0.3, 'west');
  for (const z of [-5.2, -1.4, 2.4]) hangPlant(-7.6, WALL_H - 0.2, z, 0.5 + ((((z * 7) % 3) + 3) % 3) * 0.15);
  for (const z of [-5.2, -1.2, 3.0]) hangPlant(7.7, WALL_H - 0.2, z, 0.6 + (Math.abs(z) % 3) * 0.12);
  for (const z of [-5.2, -1.4, 2.4]) for (let i = 0; i < 4; i += 1) {
    const p = onWall('west', z + (i - 1.5) * 0.4, 0.22);
    cyl(0.05, 0.04, 0.09, ['#C0756A', '#F7F3EA', '#6AA79F', '#B8613F'][i]!, p.x, 1.1, p.z, { group: 'west' });
    if (i % 2) sph(0.06, '#3F7E4D', p.x, 1.19, p.z, { group: 'west' });
    else {
      cyl(0.012, 0.012, 0.08, '#F6EFD8', p.x, 1.2, p.z, { group: 'west' });
      sph(0.014, '#FFD27A', p.x, 1.25, p.z, { unlit: true, group: 'west' });
    }
  }
  for (const x of [-5.5, 5.5]) for (let i = 0; i < 3; i += 1) {
    const p = onWall('south', x + (i - 1) * 0.4, 0.2);
    cyl(0.05, 0.04, 0.09, ['#C0756A', '#F7F3EA', '#6AA79F'][i]!, p.x, 1.3, p.z, { group: 'south' });
    sph(0.06, '#3F7E4D', p.x, 1.39, p.z, { group: 'south' });
  }

  // ------------------------------------------------------------------------------------------------ painted shade
  pad(2 * HX - 0.4, 1.0, 0, -HZ + 0.5, 0.26);
  pad(1.0, 2 * HZ - 0.4, -HX + 0.5, 0, 0.26);
  pad(1.0, 2 * HZ - 0.4, HX - 0.5, 0, 0.26);

  const signs: DecorSign[] = [
    { id: 'restaurant-welcome', x: 0, y: 3.3, z: -HZ + 0.3, within: 26, group: 'south' },
    { id: 'restaurant-reservations', x: 0, y: 1.6, z: RESTAURANT_HOST_STAND.z, within: 12 },
    { id: 'restaurant-kitchen', x: 0, y: 3.2, z: HZ - 0.3, within: 26, group: 'north' },
    { id: 'restaurant-menu', x: HX - 0.3, y: 2.9, z: -7.7, within: 14, group: 'east' },
    { id: 'restaurant-oven', x: RESTAURANT_OVEN.x, y: 2.1, z: 7.1, within: 16 },
    { id: 'restaurant-games', x: HX - 0.3, y: 2.2, z: -6.5, within: 12, group: 'east' },
  ];

  return {
    venueId: 'restaurant',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised: [],
    seatHeight: 0.5,
    signs,
    palette: { floor: TERRA, wall: CREAM, fog: '#241A14' },
    fog: { near: 34, far: 80 },
    light: { sky: '#FFE9C8', ground: '#8A6A4A', skyIntensity: 1.25, sun: '#FFE3B8', sunIntensity: 0.9 },
  };
}

