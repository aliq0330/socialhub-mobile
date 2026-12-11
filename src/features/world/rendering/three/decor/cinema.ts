import {
  CINEMA_EXIT_RAMP,
  CINEMA_LOVESEAT_CENTRES,
  CINEMA_RISE,
  CINEMA_ROWS,
  CINEMA_STEP,
  CINEMA_TIER_BACK,
  CINEMA_TIER_HALF,
  CINEMA_TIERS,
  cinemaRowHeight,
  cinemaRowZ,
} from '../../../engine/layouts/cinemaHall.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The cinema hall, dressed: carpet, acoustic wall panels with a purple LED cove, a starry ceiling, the stage with the screen and its velvet curtains, six stepped rows of
 * recliners (love seats in the back row) with LED step lights, the projection booth with its beam, exit doors, posters, and in the foyer the snack counter, the lounge bench and the ticket desk.
 * Engine coordinates; the hall is 22 m wide (x) and 26 m deep (z); the screen is at +z, the entrance at -z. The seats are generated from the layout.
 */

const HX = 11;
const HZ = 13;
const WALL_H = 7.2;

const CARPET = '#2A1422';
const WALL_A = '#5A1A2A';
const WALL_B = '#6A2030';
const SLAT = '#4A3022';
const RED = '#8E1F2F';
const SOFA = '#A63348';
const SEAT_BASE = '#1B1119';
const ARM = '#1B1A26';
const GOLD = '#D4AE5A';
const VELVET = '#7A1830';
const VELVET_DARK = '#5E1224';
const AMBER = '#FFB45A';
const BLUE = '#6FA8FF';
const PURPLE = '#9B6BFF';
const LEAF = '#3F7E4D';
const LEAF_LIGHT = '#56995F';

export function buildCinemaDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 23);
  const { parts, rnd, add, box, cyl, sph, disc, blob, pad, onWall, wallBox, frame } = k;
  const raised = CINEMA_TIERS;
  const TOP = cinemaRowHeight(CINEMA_ROWS - 1);

  // ------------------------------------------------------------------------------------------------ carpet and the diamond pattern in the aisles
  {
    box(2 * HX, 0.03, 2 * HZ, CARPET, 0, 0.015, 0);
    for (let i = -4; i <= 4; i += 1) for (let j = 0; j < 6; j += 1) {
      const x = i * 2.2;
      const z = -12 + j * 1.6;
      if (Math.abs(x) < CINEMA_TIER_HALF + 0.3 && z > CINEMA_TIER_BACK - CINEMA_EXIT_RAMP - 0.2) continue;
      box(0.5, 0.012, 0.5, '#3A1C30', x, 0.036, z, { ry: Math.PI / 4 });
    }
    // the aisle in front of the first row, and the foyer strip
    box(2 * HX - 1, 0.012, 0.18, AMBER, 0, 0.036, 5.35, { unlit: true });
  }

  // ------------------------------------------------------------------------------------------------ walls: alternate acoustic panels, wood slats, LED coves
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.3, 0.06, long, 0.6, 0.12, '#24121E');
    wallBox(side, 0, 0.55, 0.07, long, 0.05, 0.14, AMBER, { unlit: true });
    const n = Math.floor(long / 1.1);
    for (let i = 0; i < n; i += 1) {
      const a = -long / 2 + (i + 0.5) * (long / n);
      // the side walls' panels are 0.1 m shorter, so no panel top meets another in the corners
      const ph = side === 'east' || side === 'west' ? 6.1 : 6.2;
      wallBox(side, a, ph / 2 + 0.5, 0.1, long / n - 0.06, ph, 0.12, i % 2 ? WALL_B : WALL_A);
      if (i % 2) wallBox(side, a, ph / 2 + 0.5, 0.17, 0.12, ph - 0.2, 0.05, SLAT);
    }
    wallBox(side, 0, WALL_H - 0.35, 0.12, long, 0.1, 0.22, PURPLE, { unlit: true });
    wallBox(side, 0, WALL_H - 0.12, 0.1, long, 0.24, 0.2, '#2A2038');
  }

  // ------------------------------------------------------------------------------------------------ ceiling: dark slab, joists, a field of tiny stars
  box(2 * HX, 0.2, 2 * HZ, '#2A2038', 0, WALL_H + 0.1, 0, { group: 'ceiling' });
  for (let z = -11; z <= 11; z += 2.2) box(2 * HX, 0.22, 0.2, '#1B1428', 0, WALL_H - 0.11, z, { group: 'ceiling' });
  for (let i = 0; i < 180; i += 1) sph(0.035 + rnd() * 0.025, '#FFF6D8', (rnd() - 0.5) * (2 * HX - 1), WALL_H - 0.24, (rnd() - 0.5) * (2 * HZ - 1), { unlit: true, group: 'ceiling' });
  for (const [x, z] of [[-7, 6], [7, 6], [-7, -2], [7, -2], [-7, -9], [7, -9], [0, -10]] as const) {
    cyl(0.14, 0.14, 0.06, '#FFE9C4', x, WALL_H - 0.2, z, { unlit: true, group: 'ceiling' });
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [3.4, 3.4, 0.1], color: '#FFD9A0' });
  }

  // ------------------------------------------------------------------------------------------------ stage, screen, curtains
  {
    const sz = 11.9;
    box(15.4, 0.5, 1.4, '#2A1A14', 0, 0.25, sz);
    box(15.6, 0.06, 1.5, '#3A261C', 0, 0.53, sz);
    for (let i = -7; i <= 7; i += 2) sph(0.07, '#FFE9B0', i, 0.62, sz - 0.62, { unlit: true });
    box(15.4, 0.08, 0.1, GOLD, 0, 0.5, sz - 0.72);
    // the screen: a dark frame, a lit picture made of stripes of dusk, a moon, and mountain silhouettes
    const z0 = 12.7;
    box(13.6, 5.2, 0.12, '#0D0A12', 0, 3.75, z0 + 0.02);
    const stripes = ['#1B2A5A', '#27386E', '#3A4C86', '#5A5C9A', '#8A6A9A', '#C07A8A', '#E89A7A', '#F2B27A'];
    stripes.forEach((c, i) => box(13.2, 4.8 / stripes.length + 0.01, 0.05, c, 0, 1.35 + (i + 0.5) * (4.8 / stripes.length), z0 - 0.05, { unlit: true }));
    disc(0.62, '#FFF3D0', -3.2, 5.5, z0 - 0.09, { ry: Math.PI, unlit: true });
    for (const [x, h, w] of [[-5.2, 1.2, 3.6], [-2.4, 1.7, 3.2], [1.0, 1.0, 3.8], [3.9, 1.6, 3.4], [5.9, 0.9, 2.6]] as const) {
      box(w, h, 0.05, '#12122A', x, 1.35 + h / 2, z0 - 0.09, { rz: (rnd() - 0.5) * 0.0, unlit: true });
      add({ shape: 'box', x, y: 1.35 + h + 0.12, z: z0 - 0.09, size: [w * 0.55, 0.3, 0.05], color: '#12122A', rz: 0.7, unlit: true });
    }
    for (let i = 0; i < 40; i += 1) sph(0.03, '#FFFFFF', (rnd() - 0.5) * 12.4, 4.4 + rnd() * 1.6, z0 - 0.1, { unlit: true });
    // velvet curtains each side, valance and gold rod
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) box(0.6, 6.0, 0.28 + (i % 2) * 0.06, i % 2 ? VELVET_DARK : VELVET, s * (7.4 + i * 0.6), 3.4, 12.55 - (i % 2) * 0.05);
    }
    box(23, 0.8, 0.4, VELVET, 0, 6.5, 12.45);
    for (let i = -10; i <= 10; i += 1) box(1.0, 0.5, 0.2, i % 2 ? VELVET_DARK : VELVET, i * 1.06, 6.15, 12.3);
    cyl(0.06, 0.06, 23, GOLD, 0, 6.95, 12.3, { rz: Math.PI / 2 });
  }

  // ------------------------------------------------------------------------------------------------ the stepped tiers
  {
    const bw = 2 * CINEMA_TIER_HALF;
    for (let r = 1; r < CINEMA_ROWS; r += 1) {
      const h = cinemaRowHeight(r);
      const zFront = cinemaRowZ(r) + 0.5;
      const zBack = r === CINEMA_ROWS - 1 ? CINEMA_TIER_BACK : cinemaRowZ(r) - 1.0;
      box(bw, h, zFront - zBack, '#241420', 0, h / 2, (zFront + zBack) / 2);
      box(bw - 0.2, 0.03, zFront - zBack, CARPET, 0, h + 0.015, (zFront + zBack) / 2);
      // the sloping step into the row, with its lit edge
      const ang = Math.atan2(CINEMA_RISE, CINEMA_STEP);
      const len = Math.hypot(CINEMA_RISE, CINEMA_STEP);
      box(bw, 0.04, len, '#321A2A', 0, h - CINEMA_RISE / 2 - 0.0, zFront + CINEMA_STEP / 2, { rx: -ang });
      box(bw, 0.025, 0.06, AMBER, 0, h + 0.035, zFront - 0.02, { unlit: true });
      // stepped side walls with a parapet
      for (const s of [-1, 1]) {
        box(0.15, h + 0.9, zFront + CINEMA_STEP - zBack, '#3A1824', s * (CINEMA_TIER_HALF + 0.02), (h + 0.9) / 2, (zFront + CINEMA_STEP + zBack) / 2);
        box(0.19, 0.06, zFront + CINEMA_STEP - zBack + 0.04, GOLD, s * (CINEMA_TIER_HALF + 0.02), h + 0.9, (zFront + CINEMA_STEP + zBack) / 2);
        sph(0.05, BLUE, s * (CINEMA_TIER_HALF - 0.1), h + 0.1, zFront + 0.02, { unlit: true });
      }
    }
    // the first row has a lit edge too, and the long ramp behind the top row leads down to the foyer
    box(bw, 0.025, 0.06, AMBER, 0, 0.04, cinemaStepEdgeFront(), { unlit: true });
    const rl = Math.hypot(TOP, CINEMA_EXIT_RAMP);
    const ra = Math.atan2(TOP, CINEMA_EXIT_RAMP);
    const rz = CINEMA_TIER_BACK - CINEMA_EXIT_RAMP / 2;
    box(bw, 0.05, rl, '#321A2A', 0, TOP / 2 - 0.02, rz, { rx: ra });
    box(bw - 3.0, 0.03, rl, '#4A1C34', 0, TOP / 2, rz, { rx: ra });
    for (const s of [-1, 1]) {
      box(0.15, 0.9, rl, '#3A1824', s * (CINEMA_TIER_HALF + 0.02), TOP / 2 + 0.4, rz, { rx: ra });
      box(0.15, TOP / 2 + 0.3, 0.05, '#3A1824', s * (CINEMA_TIER_HALF + 0.02), TOP / 4, CINEMA_TIER_BACK - CINEMA_EXIT_RAMP);
    }
    // the wedge under the ramp is closed at the back
    box(bw, TOP, 0.06, '#241420', 0, TOP / 2, CINEMA_TIER_BACK - 0.01);
  }

  // ------------------------------------------------------------------------------------------------ seats (one for every seat of the layout)
  const recliner = (x: number, z: number) => {
    const y0 = groundHeight({ raised }, x, z);
    const f = frame(x, y0, z, 0);
    f.box(0.74, 0.3, 0.7, SEAT_BASE, 0, 0.15, -0.02);
    f.box(0.5, 0.05, 0.5, SEAT_BASE, 0, 0.42, 0);
    f.box(0.64, 0.12, 0.56, RED, 0, 0.46, 0);
    f.box(0.64, 0.8, 0.14, RED, 0, 0.88, -0.3, { rx: 0 });
    f.box(0.5, 0.2, 0.1, '#A8283A', 0, 1.3, -0.3);
    for (const s of [-1, 1]) {
      f.box(0.09, 0.32, 0.6, ARM, s * 0.38, 0.5, -0.04);
      f.cyl(0.035, 0.03, 0.08, '#444455', s * 0.38, 0.69, 0.1);
    }
    blob(0.55, x, z, 0.32, { y: y0 > 0 ? y0 + 0.04 : FLOOR_Y });
  };
  const loveseat = (cx: number, z: number) => {
    const y0 = groundHeight({ raised }, cx, z);
    const f = frame(cx, y0, z, 0);
    f.box(1.9, 0.3, 0.74, '#2A1420', 0, 0.15, -0.02);
    f.box(1.8, 0.8, 0.16, SOFA, 0, 0.88, -0.32);
    for (const s of [-1, 1]) {
      f.box(0.8, 0.14, 0.6, SOFA, s * 0.4, 0.46, 0);
      f.box(0.12, 0.4, 0.66, '#7A2438', s * 0.93, 0.5, -0.02);
    }
    blob(1.1, cx, z, 0.34, { y: y0 > 0 ? y0 + 0.04 : FLOOR_Y, stretch: 1 });
  };
  for (const seat of layout.seats) {
    const y0 = groundHeight({ raised }, seat.x, seat.z);
    if (seat.id.startsWith('couple-')) {
      // the board of the seat itself lies inside the sofa, one per seat
      box(0.5, 0.05, 0.5, '#2A1420', seat.x, y0 + 0.42, seat.z);
      blob(0.5, seat.x, seat.z, 0.3, { y: y0 > 0 ? y0 + 0.04 : FLOOR_Y });
    } else recliner(seat.x, seat.z);
  }
  const zTop = cinemaRowZ(CINEMA_ROWS - 1);
  for (const cx of CINEMA_LOVESEAT_CENTRES) loveseat(cx, zTop);
  // LED lights along the aisle edges: a blue dot on every step edge
  for (let r = 1; r < CINEMA_ROWS; r += 1) for (const x of [-4.6, 4.6, 0]) sph(0.045, BLUE, x, cinemaRowHeight(r) + 0.07, cinemaRowZ(r) + 0.48, { unlit: true });

  // ------------------------------------------------------------------------------------------------ projection booth and its beam
  {
    const o = { group: 'south' as const };
    const y = TOP + 3.4;
    box(2.6, 1.7, 0.2, '#0B0A10', 0, y, -HZ + 0.12, o);
    box(2.2, 1.3, 0.12, '#1A2236', 0, y, -HZ + 0.2, { ...o, unlit: true });
    box(0.7, 0.4, 0.5, '#2A2A34', 0, y - 0.15, -HZ + 0.5, o);
    sph(0.12, '#FFF6D8', 0, y - 0.1, -HZ + 0.8, { ...o, unlit: true });
    add({ shape: 'shaft', x: 0, y: y - 0.1, z: -HZ + 0.9, size: [0.5, y - 0.2, 20, 0.12], color: '#FFF1D0', ry: 0, group: 'south' });
    for (let i = 0; i < 14; i += 1) sph(0.025, '#FFFFFF', (rnd() - 0.5) * 1.6, y - 0.3 - rnd() * 1.6, -HZ + 1.5 + rnd() * 9, { unlit: true });
  }

  // ------------------------------------------------------------------------------------------------ exit doors, posters, sconces, neon
  for (const side of ['west', 'east'] as const) {
    const zc = 10.2;
    wallBox(side, zc, 1.3, 0.08, 1.5, 2.6, 0.14, '#1B1119');
    wallBox(side, zc, 1.3, 0.16, 1.3, 2.4, 0.05, '#3A2A38');
    wallBox(side, zc, 2.95, 0.18, 1.2, 0.34, 0.06, '#0F5E32', { unlit: true });
    const p = onWall(side, zc, 0.5);
    add({ shape: 'glow', x: p.x, y: FLOOR_Y + 0.004, z: p.z, size: [1.8, 2.2, 0.1], color: '#8CFFB0' });
  }
  for (const [i, z] of [-9.6, -7.2, -5.2, -3.3].entries()) {
    wallBox('west', z, 2.8, 0.13, 1.1, 1.6, 0.1, '#14101C');
    const cols = ['#C23A4A', '#3A6AC2', '#E0A83A', '#3AA88A'] as const;
    wallBox('west', z, 2.8, 0.19, 0.9, 1.45, 0.04, cols[i]!, { unlit: true });
    wallBox('west', z, 2.35, 0.21, 0.6, 0.35, 0.03, '#1B1428', { unlit: true });
  }
  for (const side of ['west', 'east'] as const) for (const z of [-7, 0, 7]) {
    wallBox(side, z, 4.6, 0.3, 0.2, 0.4, 0.14, GOLD);
    const p = onWall(side, z, 0.42);
    sph(0.1, '#FFDDAA', p.x, 4.85, p.z, { unlit: true, group: side });
  }
  {
    wallBox('south', 0, 5.7, 0.14, 4.4, 1.0, 0.1, '#14101C');
    wallBox('south', 0, 5.7, 0.24, 4.2, 0.8, 0.04, '#FF3E86', { unlit: true });
    wallBox('south', 0, 5.7, 0.28, 3.9, 0.5, 0.03, '#2A0A1C', { unlit: true });
  }

  // ------------------------------------------------------------------------------------------------ foyer: snack counter, popcorn machine, lounge bench, ticket desk, plants
  {
    const cx = 8.6;
    const cz = -8.8;
    box(1.6, 1.1, 5.2, '#2A1A14', cx, 0.55, cz);
    box(1.8, 0.1, 5.4, '#E8D9B8', cx, 1.15, cz);
    box(1.62, 0.12, 5.22, GOLD, cx, 0.9, cz);
    for (let i = 0; i < 5; i += 1) box(0.05, 0.7, 0.8, '#4A2A1A', cx - 0.82, 0.5, cz - 2.0 + i * 1.0);
    // the popcorn machine
    box(0.8, 0.8, 0.8, '#C0201E', cx, 1.6, cz - 1.2);
    box(0.7, 0.7, 0.7, '#F2F2F0', cx, 2.35, cz - 1.2, { unlit: true });
    for (let i = 0; i < 18; i += 1) sph(0.09, '#FFF1B8', cx + (rnd() - 0.5) * 0.5, 2.15 + rnd() * 0.4, cz - 1.2 + (rnd() - 0.5) * 0.5);
    box(0.9, 0.1, 0.9, GOLD, cx, 2.75, cz - 1.2);
    // cups and boxes
    for (let i = 0; i < 6; i += 1) cyl(0.08, 0.06, 0.2, i % 2 ? '#C0201E' : '#F2F2F0', cx - 0.4, 1.3, cz + 0.4 + i * 0.25);
    box(0.5, 0.4, 0.4, '#1B1428', cx, 1.4, cz + 1.8);
    // the menu board above, dark with an amber trim (the prices are not drawn)
    const o = { group: 'east' as const };
    box(0.08, 1.5, 3.4, '#0F0B14', HX - 0.12, 3.6, cz, o);
    box(0.05, 1.3, 3.2, '#1B1428', HX - 0.18, 3.6, cz, { ...o, unlit: true });
    box(0.06, 0.06, 3.3, AMBER, HX - 0.2, 4.3, cz, { ...o, unlit: true });
    box(0.06, 0.06, 3.3, AMBER, HX - 0.2, 2.9, cz, { ...o, unlit: true });
    pad(2.4, 5.8, cx, cz, 0.3);
    // the lounge bench, red
    box(0.9, 0.4, 2.6, RED, 5.7, 0.4, -11);
    box(0.3, 0.6, 2.6, RED, 5.45, 0.9, -11);
    for (const z of [-12.1, -9.9]) box(0.8, 0.4, 0.08, '#1B1119', 5.7, 0.2, z);
    pad(1.5, 3.1, 5.7, -11, 0.3);
    // the ticket desk
    box(2.0, 1.0, 0.8, '#2A1A14', -8.2, 0.5, -10.8);
    box(2.2, 0.08, 1.0, '#E8D9B8', -8.2, 1.04, -10.8);
    box(0.5, 0.36, 0.04, '#222a38', -8.5, 1.3, -10.95, { rx: -0.2 });
    box(0.4, 0.2, 0.3, '#14101C', -7.8, 1.16, -10.7);
    pad(2.6, 1.4, -8.2, -10.8, 0.3);
  }
  for (const [x, z] of [[-HX + 0.9, -HZ + 1], [-HX + 0.9, HZ - 1.4]] as const) {
    blob(0.9, x, z, 0.32);
    cyl(0.28, 0.22, 0.5, '#C9B38A', x, 0.25, z);
    for (let i = 0; i < 12; i += 1) {
      const a = rnd() * 6.28;
      const r = rnd() * 0.3;
      sph(0.24, i % 3 ? LEAF : LEAF_LIGHT, x + Math.cos(a) * r, 0.8 + rnd() * 1.1, z + Math.sin(a) * r);
    }
  }
  // the entrance: double doors in the front wall
  {
    wallBox('south', 0, 1.5, 0.1, 3.0, 3.0, 0.2, '#1B1119');
    wallBox('south', -0.72, 1.4, 0.2, 1.4, 2.8, 0.1, '#3A2A38');
    wallBox('south', 0.72, 1.4, 0.2, 1.4, 2.8, 0.1, '#3A2A38');
    for (const x of [-0.12, 0.12]) {
      const p = onWall('south', x, 0.3);
      sph(0.05, GOLD, p.x, 1.4, p.z, { group: 'south' });
    }
  }

  // ------------------------------------------------------------------------------------------------ painted shade
  pad(2 * HX - 0.4, 1.3, 0, HZ - 0.55, 0.3);
  pad(2 * HX - 0.4, 1.3, 0, -HZ + 0.55, 0.3);
  pad(1.3, 2 * HZ - 0.4, -HX + 0.55, 0, 0.3);
  pad(1.3, 2 * HZ - 0.4, HX - 0.55, 0, 0.3);
  pad(16, 2.2, 0, 11.4, 0.35);

  const signs: DecorSign[] = [
    { id: 'cinema-booth', x: 0, y: TOP + 4.5, z: -HZ + 0.5, within: 24, group: 'south' },
    { id: 'cinema-tickets', x: -8.2, y: 1.8, z: -10.8, within: 12 },
    { id: 'cinema-snacks', x: 8.6, y: 3.2, z: -8.8, within: 14 },
    { id: 'cinema-exit-left', x: -HX + 0.4, y: 3.3, z: 10.2, within: 14, group: 'west' },
    { id: 'cinema-exit-right', x: HX - 0.4, y: 3.3, z: 10.2, within: 14, group: 'east' },
    { id: 'cinema-neon', x: 0, y: 5.7, z: -HZ + 0.4, within: 26, group: 'south' },
  ];

  return {
    venueId: 'cinema-hall',
    parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised,
    seatHeight: 0.5,
    signs,
    palette: { floor: CARPET, wall: '#3A2434', fog: '#1E1626' },
    fog: { near: 34, far: 80 },
    light: { sky: '#FFE2D0', ground: '#4A3040', skyIntensity: 1.3, sun: '#FFE0C8', sunIntensity: 1.0 },
  };
}

function cinemaStepEdgeFront(): number {
  return cinemaRowZ(0) + 0.5;
}
