import { HOME_DINING, HOME_ISLAND, HOME_SOFA } from '../../../engine/layouts/home.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The home, dressed: one open 12 m by 10 m flat with a warm plank floor. Living room (sofa, armchair, TV, bookcase) in the north-west, kitchen with a breakfast island
 * in the north-east, a dining table in the east, the bedroom corner in the south-west, the front door in the south wall and a sliding balcony door in the east wall.
 * Sun comes through the windows as painted beams; the lamps are unlit bulbs: no shadow maps, no point lights. Engine coordinates; the seats come from the layout.
 */

const HX = 6;
const HZ = 5;
const WALL_H = 3.2;
const WOOD = '#C89B6A';
const WOOD2 = '#B98C5C';
const WOOD3 = '#D2A774';
const WALL = '#EFE6D8';
const TRIM = '#FFFFFF';
const DARK = '#2E2A28';
const SOFA = '#5E7C8A';
const SOFA2 = '#789BA8';
const TEAL = '#2F6B66';
const MUSTARD = '#E8B84A';
const TERRA = '#C0756A';
const SKY = '#CFE8F7';
const SUN = '#FFE2A8';

export function buildHomeDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 29);
  const { add, box, cyl, sph, disc, blob, pad, wallBox, frame, onWall, rnd } = k;

  const lamp = (x: number, y: number, z: number, shade = '#FFF1D0') => {
    cyl(0.03, 0.05, 0.06, DARK, x, y + 0.03, z);
    cyl(0.1, 0.14, 0.18, shade, x, y + 0.17, z, { unlit: true });
  };
  const book = (x: number, y: number, z: number, n: number, along: 'x' | 'z') => {
    for (let i = 0; i < n; i += 1) {
      const h = 0.2 + ((i * 7) % 5) * 0.025;
      const c = ['#7A1F2E', '#1F3A5A', '#2F5A3A', '#B8955A', '#4A2E1C', TERRA][(i * 3 + n) % 6]!;
      if (along === 'x') box(0.04, h, 0.2, c, x + i * 0.045, y + h / 2, z);
      else box(0.2, h, 0.04, c, x, y + h / 2, z + i * 0.045);
    }
  };
  /** A window on a wall: lit glass, white frame and cross bars, a sill, curtains and a painted sunbeam. */
  const window = (side: Side, along: number, w: number, h: number, y: number, curtain: string, sun = true) => {
    wallBox(side, along, y, 0.04, w, h, 0.03, SKY, { unlit: true });
    wallBox(side, along, y + h / 2, 0.07, w + 0.12, 0.06, 0.07, TRIM);
    wallBox(side, along, y - h / 2, 0.07, w + 0.12, 0.06, 0.07, TRIM);
    for (const s of [-1, 1]) wallBox(side, along + (s * w) / 2, y, 0.07, 0.06, h + 0.06, 0.07, TRIM);
    wallBox(side, along, y, 0.08, 0.04, h, 0.04, TRIM);
    wallBox(side, along, y, 0.08, w, 0.04, 0.04, TRIM);
    wallBox(side, along, y - h / 2 - 0.06, 0.12, w + 0.3, 0.05, 0.18, TRIM);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i += 1) wallBox(side, along + s * (w / 2 + 0.2 + i * 0.1), y + 0.15, 0.14 + (i % 2) * 0.03, 0.1, h + 0.5, 0.08, curtain);
    wallBox(side, along, y + h / 2 + 0.3, 0.16, w + 1.0, 0.03, 0.03, '#8A6A3A');
    if (sun) {
      const p = onWall(side, along, 0.1);
      add({ shape: 'shaft', x: p.x, y: y + h / 2, z: p.z, size: [w, y + h / 2, 3.2, 0.1, h], color: SUN, ry: p.facing });
    }
  };
  /** A dining or stool chair for the layout seat at (x, z) facing `rot`: the seat board is added later for every seat. */
  const chair = (x: number, z: number, rot: number, c: string, back = true) => {
    const f = frame(x, 0, z, rot);
    for (const [lx, ff] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]] as const) f.box(0.04, 0.4, 0.04, DARK, lx, 0.2, ff);
    if (back) {
      f.box(0.42, 0.34, 0.04, c, 0, 0.66, -0.27);
      for (const s of [-1, 1]) f.box(0.04, 0.36, 0.06, DARK, s * 0.2, 0.62, -0.27);
    }
    blob(0.4, x, z, 0.28);
  };

  // ------------------------------------------------------------------------------------------------ floor: warm planks, kitchen tiles, entrance mat, rugs
  for (let i = 0; i < 24; i += 1) box(0.5, 0.024, 2 * HZ, [WOOD, WOOD2, WOOD3][i % 3]!, -HX + 0.25 + i * 0.5, 0, 0);
  box(5.6, 0.02, 3.0, '#E8E1D2', 3.1, 0.014, 3.5); // kitchen tiles (top 0.024, 12 mm over the planks)
  for (let i = 0; i < 11; i += 1) for (let j = 0; j < 6; j += 1) if ((i + j) % 2) box(0.5, 0.01, 0.5, '#B9AE98', 0.55 + i * 0.5, 0.027, 2.25 + j * 0.5);
  k.rug(-3, 3.0, 3.2, 2.0, '#B94A3A', '#E7D8B8', 0.03); // living-room rug (tops 0.036 / 0.044 / 0.052)
  k.rug(3.6, -1.2, 2.8, 2.2, TEAL, '#EFE3C8', 0.03);
  box(1.2, 0.012, 0.8, '#6A4B3A', 0, 0.03, -4.55); // door mat
  box(2.6, 0.012, 1.8, '#A59BB8', -4.6, 0.03, -3.9); // bedroom rug (under the bed)
  add({ shape: 'glow', x: -3, y: FLOOR_Y + 0.004, z: 1.0, size: [4, 3, 0.1], color: SUN });
  add({ shape: 'glow', x: 3.5, y: FLOOR_Y + 0.004, z: -2.5, size: [5, 4, 0.08], color: SUN });

  // ------------------------------------------------------------------------------------------------ walls: skirting, picture rails, windows, doors
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.07, 0.03, long, 0.14, 0.04, TRIM);
    wallBox(side, 0, WALL_H - 0.08, 0.04, long, 0.1, 0.08, TRIM);
    wallBox(side, 0, 1.0, 0.025, long, 0.03, 0.02, '#E2D6C0');
  }
  window('south', -3.6, 1.4, 1.4, 1.7, TERRA);
  window('south', 3.6, 1.4, 1.4, 1.7, TERRA);
  window('north', 0.0, 1.0, 1.1, 1.8, MUSTARD, false);
  window('west', -4.0, 1.4, 1.4, 1.7, '#7E9A6B');
  // balcony sliding door in the east wall (lit glass, two leaves) with a rail outside
  wallBox('east', 1.0, 1.1, 0.04, 2.2, 2.2, 0.03, SKY, { unlit: true });
  wallBox('east', 1.0, 2.25, 0.07, 2.3, 0.07, 0.07, TRIM);
  wallBox('east', 1.0, 0.04, 0.07, 2.3, 0.08, 0.07, TRIM);
  for (const z of [-0.15, 1.0, 2.15]) wallBox('east', z, 1.12, 0.07, 0.06, 2.24, 0.07, TRIM);
  wallBox('east', 0.7, 1.1, 0.1, 0.05, 2.1, 0.05, '#9A9A9A');
  add({ shape: 'shaft', x: HX - 0.1, y: 2.2, z: 1.0, size: [2.2, 2.2, 3.6, 0.1, 2.2], color: SUN, ry: -Math.PI / 2 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i += 1) wallBox('east', 1.0 + s * (1.3 + i * 0.1), 1.2, 0.14 + (i % 2) * 0.03, 0.1, 2.5, 0.08, '#F3E9D2');
  // front door in the south wall, coat hooks and a mirror
  wallBox('south', 0, 1.05, 0.045, 1.1, 2.1, 0.04, '#7A4B2E');
  wallBox('south', 0, 1.05, 0.07, 0.9, 1.9, 0.03, '#8B5A38');
  wallBox('south', 0, 2.2, 0.075, 1.3, 0.1, 0.07, TRIM);
  for (const s of [-1, 1]) wallBox('south', s * 0.6, 1.05, 0.075, 0.1, 2.2, 0.07, TRIM);
  { const p = onWall('south', 0.32, 0.1); sph(0.045, '#C9A24A', p.x, 1.0, p.z, { group: 'south' }); }
  wallBox('south', 1.6, 1.5, 0.05, 0.6, 1.0, 0.03, '#6A4B3A');
  wallBox('south', 1.6, 1.5, 0.08, 0.5, 0.9, 0.03, '#CFE4EA');
  wallBox('south', -1.6, 1.8, 0.05, 1.0, 0.05, 0.05, DARK);
  for (let i = 0; i < 4; i += 1) wallBox('south', -1.9 + i * 0.2, 1.74, 0.09, 0.03, 0.1, 0.05, '#C9A24A');

  // pictures and a wall clock
  k.gallery('north', -3, 2.35, 2, 1, 0.08, 0.1);
  k.framed('east', -3.0, 1.9, 1.2, 0.9, '#3B2A1E', 2, 0.08);
  k.framed('west', 2.4, 1.9, 1.0, 1.0, '#F1E6D2', 0, 0.08);
  k.framed('west', 0.4, 1.9, 0.8, 1.0, '#3B2A1E', 1, 0.08);
  { const c = onWall('north', 3.0, 0.07); disc(0.22, '#2E2A28', c.x, 2.6, c.z, { ry: c.facing, group: 'north' }); disc(0.19, '#FFF8E8', c.x, 2.6, c.z - 0.01, { ry: c.facing, group: 'north' }); }

  // ------------------------------------------------------------------------------------------------ living room: sofa, armchair, coffee table, TV, bookcase, lamps
  {
    const f = frame(HOME_SOFA.x, 0, HOME_SOFA.z, 0);
    f.box(3.7, 0.2, 0.9, SOFA, 0, 0.3, 0); // base under the three seat boards
    f.box(3.7, 0.5, 0.22, SOFA, 0, 0.55, -0.4); // the back, 0.27+ m behind the seat centres
    for (const s of [-1, 1]) f.box(0.22, 0.34, 0.94, SOFA2, s * 1.9, 0.48, 0);
    for (let i = 0; i < 3; i += 1) f.box(0.5, 0.34, 0.1, i % 2 ? MUSTARD : TERRA, (i - 1) * 1.2, 0.68, -0.22, { ry: 0 });
    for (const s of [-1, 1]) f.box(0.06, 0.12, 0.06, DARK, s * 1.8, 0.06, 0.4);
    blob(2.5, HOME_SOFA.x, HOME_SOFA.z + 0.1, 0.22, { stretch: 0.6 });
  }
  { // the armchair a1 faces west (rot -π/2)
    const f = frame(-0.6, 0, 3.2, -Math.PI / 2);
    f.box(0.9, 0.2, 0.85, TEAL, 0, 0.3, 0);
    f.box(0.9, 0.5, 0.2, TEAL, 0, 0.55, -0.3);
    for (const s of [-1, 1]) f.box(0.16, 0.34, 0.76, '#3F8A82', s * 0.5, 0.48, 0);
    f.box(0.35, 0.3, 0.08, MUSTARD, 0, 0.7, -0.17);
    blob(0.75, -0.6, 3.2, 0.2);
  }
  // coffee table with a plant, a book and a mug; side table with a lamp
  box(1.4, 0.05, 0.6, '#8A5B38', -3, 0.44, 3.7);
  for (const [lx, lz] of [[-0.6, -0.22], [0.6, -0.22], [-0.6, 0.22], [0.6, 0.22]] as const) cyl(0.03, 0.03, 0.42, DARK, -3 + lx, 0.21, 3.7 + lz);
  box(0.3, 0.04, 0.22, '#7A1F2E', -3.4, 0.49, 3.7);
  box(0.26, 0.03, 0.2, '#1F3A5A', -3.4, 0.525, 3.7, { ry: 0.3 });
  cyl(0.04, 0.035, 0.08, '#F7F3EA', -2.7, 0.51, 3.65);
  cyl(0.1, 0.07, 0.1, TERRA, -2.9, 0.51, 3.85);
  for (let i = 0; i < 5; i += 1) sph(0.07, i % 2 ? '#3F7E4D' : '#56995F', -2.9 + (rnd() - 0.5) * 0.1, 0.62 + i * 0.03, 3.85 + (rnd() - 0.5) * 0.1);
  blob(1.0, -3, 3.7, 0.2, { stretch: 1.4 });
  box(0.45, 0.5, 0.45, '#8A5B38', -1.05, 0.25, 4.6);
  lamp(-1.05, 0.5, 4.6);
  // the TV unit: low cabinet, a big flat screen (lit), soundbar and plants
  box(2.6, 0.45, 0.5, '#6A4B3A', -3, 0.225, 4.6);
  for (const x of [-4.0, -3.0, -2.0]) box(0.8, 0.3, 0.02, '#7A5A46', x, 0.24, 4.34);
  box(1.7, 0.95, 0.06, '#0C0C10', -3, 1.2, 4.88);
  box(1.6, 0.85, 0.02, '#2A4F7A', -3, 1.2, 4.84, { unlit: true });
  box(1.1, 0.4, 0.02, '#5C9AD0', -3.1, 1.3, 4.83, { unlit: true });
  box(0.9, 0.08, 0.12, '#1B1B1F', -3, 0.5, 4.5);
  for (const x of [-4.1, -1.9]) { cyl(0.1, 0.08, 0.16, TERRA, x, 0.53, 4.6); for (let i = 0; i < 4; i += 1) sph(0.1, '#3F7E4D', x + (i % 2 - 0.5) * 0.08, 0.7 + i * 0.07, 4.6); }
  // bookcase on the west wall
  {
    const f = frame(-5.6, 0, 3.5, Math.PI / 2);
    f.box(1.8, 2.0, 0.5, '#8A5B38', 0, 1.0, 0);
    for (const y of [0.45, 0.85, 1.25, 1.65]) f.box(1.74, 0.03, 0.44, '#6A4B3A', 0, y, 0);
    for (let i = 0; i < 4; i += 1) for (const z0 of [2.75, 3.35, 3.95]) book(-5.5, 0.47 + i * 0.4, z0 + (i % 2) * 0.05, 8, 'z');
    sph(0.1, '#E8B84A', -5.35, 1.35, 3.9);
  }
  pad(4.2, 2.6, -3, 3.0, 0.22);

  // ------------------------------------------------------------------------------------------------ kitchen: counter, hob, sink, cabinets, fridge, island, stools
  {
    box(4.4, 0.9, 0.7, '#F1EBDD', 2.8, 0.45, 4.55);
    box(4.5, 0.05, 0.75, '#3A3A40', 2.8, 0.925, 4.55);
    for (const x of [1.0, 1.9, 3.1, 4.0]) box(0.8, 0.7, 0.02, '#D9D0BC', x, 0.5, 4.19);
    for (const x of [1.0, 1.9, 3.1, 4.0]) box(0.05, 0.12, 0.03, '#9A9A9A', x + 0.3, 0.7, 4.17);
    for (const x of [1.2, 2.2, 3.4, 4.4]) box(0.9, 0.7, 0.35, '#F1EBDD', x, 2.0, 4.8); // wall cabinets
    box(0.6, 0.01, 0.4, '#1B1B1F', 3.2, 0.96, 4.5); // hob
    for (const [dx, dz] of [[-0.12, -0.08], [0.12, -0.08], [-0.12, 0.1], [0.12, 0.1]] as const) cyl(0.07, 0.07, 0.012, '#444450', 3.2 + dx, 0.97, 4.5 + dz);
    box(0.6, 0.02, 0.4, '#A8B0B8', 1.6, 0.96, 4.5); // sink
    cyl(0.01, 0.01, 0.3, '#A8B0B8', 1.6, 1.1, 4.7);
    box(0.7, 2.0, 0.65, '#E3E6E8', 5.35, 1.0, 4.55); // fridge
    box(0.03, 0.5, 0.04, '#9A9A9A', 5.0, 1.3, 4.2);
    cyl(0.12, 0.1, 0.22, '#C9A24A', 4.5, 1.05, 4.5); // a pot
    for (let i = 0; i < 4; i += 1) cyl(0.015, 0.015, 0.25, ['#C0392B', '#6B8E23', '#E8B84A', '#7A8FB5'][i]!, 2.2 + i * 0.06, 1.1, 4.75);
    cyl(0.04, 0.03, 0.12, '#F7F3EA', 2.0, 1.0, 4.5);
    lamp(4.9, 0.95, 4.7);
    pad(5.2, 1.4, 2.9, 4.4, 0.2);
  }
  { // the breakfast island (0.8 m high so that low stools fit)
    const f = frame(HOME_ISLAND.x, 0, HOME_ISLAND.z, 0);
    f.box(HOME_ISLAND.w, 0.72, HOME_ISLAND.d - 0.1, '#6A8A8A', 0, 0.36, 0);
    f.box(HOME_ISLAND.w + 0.1, 0.06, HOME_ISLAND.d + 0.1, '#EFEAE0', 0, 0.78, 0);
    cyl(0.14, 0.1, 0.1, '#F3C063', HOME_ISLAND.x - 0.5, 0.86, HOME_ISLAND.z, { }); // a fruit bowl
    for (let i = 0; i < 4; i += 1) sph(0.05, ['#D9402B', '#F2C063', '#6B8E23', '#D9402B'][i]!, HOME_ISLAND.x - 0.5 + (i % 2 - 0.5) * 0.1, 0.93, HOME_ISLAND.z + (Math.floor(i / 2) - 0.5) * 0.1);
    cyl(0.1, 0.12, 0.22, '#F7F3EA', HOME_ISLAND.x + 0.6, 0.93, HOME_ISLAND.z);
    for (let i = 0; i < 4; i += 1) sph(0.09, ['#E04A8F', '#F2C063', '#FFF1D0', '#E04A8F'][i]!, HOME_ISLAND.x + 0.6 + (i % 2 - 0.5) * 0.08, 1.12 + (i % 3) * 0.04, HOME_ISLAND.z + (Math.floor(i / 2) - 0.5) * 0.08);
    blob(1.5, HOME_ISLAND.x, HOME_ISLAND.z, 0.2, { stretch: 1.4 });
  }
  for (const seat of layout.seats) if (seat.id.startsWith('k')) { // round stools: the seat board is a 0.05 m disc
    cyl(0.03, 0.03, 0.4, DARK, seat.x, 0.2, seat.z);
    cyl(0.2, 0.2, 0.03, DARK, seat.x, 0.047, seat.z);
    blob(0.4, seat.x, seat.z, 0.28);
  }

  // ------------------------------------------------------------------------------------------------ dining table, pendant lamp, sideboard
  {
    const t = HOME_DINING;
    box(t.w, 0.05, t.d, '#A56F4A', t.x, 0.74, t.z);
    for (const [dx, dz] of [[-0.8, -0.38], [0.8, -0.38], [-0.8, 0.38], [0.8, 0.38]] as const) box(0.07, 0.72, 0.07, '#6B4128', t.x + dx, 0.36, t.z + dz);
    cyl(0.12, 0.1, 0.14, '#C9B38A', t.x, 0.83, t.z);
    for (let i = 0; i < 5; i += 1) sph(0.07, ['#E04A8F', '#F29A4A', '#FFF1D0', '#E04A8F', '#F29A4A'][i]!, t.x + (i - 2) * 0.03, 0.97 + (i % 2) * 0.05, t.z + (i % 3 - 1) * 0.03);
    for (const dx of [-0.6, 0.6]) for (const dz of [-0.2, 0.2]) { cyl(0.13, 0.11, 0.02, '#F4F1EA', t.x + dx, 0.77, t.z + dz); }
    blob(1.6, t.x, t.z, 0.2, { stretch: 1.2 });
    cyl(0.01, 0.01, WALL_H - 2.05, DARK, t.x, (WALL_H + 2.05) / 2, t.z, { group: 'ceiling' });
    cyl(0.1, 0.32, 0.28, MUSTARD, t.x, 1.9, t.z, { group: 'ceiling' });
    sph(0.07, '#FFF4D0', t.x, 1.8, t.z, { unlit: true, group: 'ceiling' });
  }
  for (const seat of layout.seats) if (seat.id.startsWith('d')) chair(seat.x, seat.z, seat.rot, seat.id === 'd1' || seat.id === 'd4' ? TERRA : '#6AA79F');
  // the TV-side sofa table and balcony plants
  for (const [x, z] of [[5.5, 2.0], [5.5, -0.2]] as const) k.plant(x, z, 1.25, '#B5643C');
  { // a floor lamp by the sofa and a cat tree near the balcony
    cyl(0.02, 0.02, 1.5, DARK, -5.0, 0.75, 1.0);
    cyl(0.18, 0.28, 0.3, '#FFF1D0', -5.0, 1.6, 1.0, { unlit: true });
    cyl(0.18, 0.18, 0.03, DARK, -5.0, 0.015, 1.0);
    cyl(0.2, 0.2, 0.03, '#8A6A4A', 5.35, 0.04, -3.9);
    cyl(0.05, 0.05, 0.7, '#C9B38A', 5.35, 0.4, -3.9);
    box(0.5, 0.06, 0.4, '#E8D9B8', 5.35, 0.78, -3.9);
    box(0.4, 0.3, 0.4, '#B98C5C', 5.35, 0.15, -3.9);
    sph(0.12, '#2E2A28', 5.2, 0.9, -3.9);
    blob(0.5, 5.35, -3.9, 0.25);
  }

  // ------------------------------------------------------------------------------------------------ bedroom corner: bed, bedside tables, wardrobe, desk
  {
    const f = frame(-4.6, 0, -3.6, Math.PI / 2); // the head is at the west wall; local f is east
    f.box(1.7, 0.32, 2.2, '#8A5B38', 0, 0.16, 0);
    f.box(1.6, 0.18, 2.0, '#F4EFE4', 0, 0.42, 0.05); // mattress
    f.box(1.62, 0.04, 1.2, '#7E9A6B', 0, 0.52, 0.5); // duvet
    f.box(1.66, 0.04, 0.4, '#E8B84A', 0, 0.54, 0.0);
    for (const s of [-1, 1]) f.box(0.6, 0.12, 0.36, '#FFFFFF', s * 0.4, 0.55, -0.8);
    f.box(1.8, 0.9, 0.1, '#6A4B3A', 0, 0.75, -1.12); // headboard
    for (const s of [-1, 1]) f.box(0.08, 0.1, 0.08, DARK, s * 0.78, 0.05, 1.0);
    blob(2.4, -4.6, -3.6, 0.22, { stretch: 1.2, ry: Math.PI / 2 });
    for (const z of [-2.2, -4.65]) {
      box(0.5, 0.5, 0.5, '#8A5B38', -5.55, 0.25, z);
      lamp(-5.55, 0.5, z);
    }
    box(0.6, 2.0, 1.6, '#E3D5BC', -5.6, 1.0, -0.7);
    for (const z of [-1.1, -0.3]) { box(0.02, 1.85, 0.7, '#D5C5A8', -5.28, 1.0, z); box(0.03, 0.2, 0.03, '#9A9A9A', -5.26, 1.0, z + 0.25 * Math.sign(z + 0.7)); }
    blob(1.2, -5.5, -0.7, 0.2, { stretch: 1.4 });
  }
  { // shoe rack and umbrella stand by the door
    box(1.0, 0.4, 0.4, '#8A5B38', -1.6, 0.2, -4.5);
    for (let i = 0; i < 3; i += 1) box(0.22, 0.1, 0.12, [DARK, TERRA, '#E8E1D2'][i]!, -1.9 + i * 0.3, 0.45, -4.5);
    cyl(0.1, 0.08, 0.35, '#6A8A8A', 1.7, 0.18, -4.6);
    cyl(0.015, 0.015, 0.5, '#C0392B', 1.7, 0.5, -4.6);
    blob(0.8, -1.6, -4.5, 0.2, { stretch: 1.6 });
  }

  // ------------------------------------------------------------------------------------------------ ceiling: slab, a ceiling light, fairy lights
  box(2 * HX, 0.1, 2 * HZ, '#F4EFE4', 0, WALL_H + 0.05, 0, { group: 'ceiling' });
  for (const [x, z] of [[-3, 1.5], [3.4, 0.8], [0, -2.5]] as const) {
    cyl(0.28, 0.28, 0.06, '#FFFFFF', x, WALL_H - 0.04, z, { group: 'ceiling' });
    cyl(0.22, 0.22, 0.02, '#FFF1D0', x, WALL_H - 0.08, z, { unlit: true, group: 'ceiling' });
  }
  k.fairy(-5.9, 2.7, 1.6, -4.2, 2.7, 4.9, 14, 0.2);
  k.hangPlant(-0.2, WALL_H - 0.02, 0.4, 0.5);

  // ------------------------------------------------------------------------------------------------ seat boards and shadows
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised: [] }, seat.x, seat.z);
    const kitchen = seat.id.startsWith('k');
    if (kitchen) cyl(0.2, 0.2, 0.05, DARK, seat.x, gy + 0.42, seat.z);
    else box(0.5, 0.05, 0.5, seat.id.startsWith('s') ? SOFA2 : seat.id === 'a1' ? '#3F8A82' : seat.id === 'd1' || seat.id === 'd4' ? '#D88A7E' : '#8FC5BD', seat.x, gy + 0.42, seat.z);
    blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }
  // a glass of juice and a game on the dining table: a plain board and four pawns
  box(0.4, 0.015, 0.4, '#F1E6D2', HOME_DINING.x - 0.1, 0.775, HOME_DINING.z - 0.2, { ry: 0.2 });
  for (let i = 0; i < 4; i += 1) cyl(0.025, 0.03, 0.06, ['#C0392B', '#2F6B66', '#E8B84A', '#3E6FB0'][i]!, HOME_DINING.x - 0.2 + (i % 2) * 0.2, 0.82, HOME_DINING.z - 0.3 + Math.floor(i / 2) * 0.2);

  const signs: DecorSign[] = [
    { id: 'home-living', x: -3, y: 2.55, z: HZ - 0.3, within: 20, group: 'north' },
    { id: 'home-kitchen', x: 3.4, y: 2.75, z: HZ - 0.3, within: 20, group: 'north' },
    { id: 'home-door', x: 0, y: 2.55, z: -HZ + 0.15, within: 16, group: 'south' },
    { id: 'home-balcony', x: HX - 0.15, y: 2.6, z: 1.0, within: 16, group: 'east' },
    { id: 'home-games', x: HOME_DINING.x, y: 1.55, z: HOME_DINING.z, within: 14 },
  ];

  return {
    venueId: 'home',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised: [],
    seatHeight: 0.46,
    signs,
    palette: { floor: '#C89B6A', wall: WALL, fog: '#1B1612' },
    fog: { near: 40, far: 90 },
    light: { sky: '#FFF1DC', ground: '#8A7560', skyIntensity: 1.7, sun: '#FFE2B0', sunIntensity: 0.9 },
  };
}
