import { LOBBY_CART, LOBBY_COLUMNS, LOBBY_DESK, LOBBY_PLANTS } from '../../../engine/layouts/hotelLobby.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import { createStageKit } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The hotel lobby, dressed: a 26 m by 22 m hall with a chequered marble floor and a compass medallion, a red runner from the revolving door to the reception desk,
 * five chandeliers under a coffered ceiling, four columns, tall windows with curtains on the west wall (painted sun beams), a key wall behind a marble reception desk,
 * two lifts in the east wall, a palm garden and a grand piano on a dais with three armchairs in front of each, a bookcase with a standing chess table, and a few guests.
 * Light is painted (unlit bulbs, windows and glows, sun shafts): no shadow maps, no point lights.
 * Engine coordinates; the reception is at +z, the entrance at -z. The armchair seats are generated from the layout.
 */

const HX = 13;
const HZ = 11;
const WALL_H = 6.4;
const GOLD = '#C9A24A';
const CREAM = '#EADFC8';
const MARB2 = '#A89C80';
const WOOD = '#4A2E1C';
const WOOD2 = '#6B4128';
const EMER = '#1F5A4A';
const BURG = '#7A1F2E';

/** The pieces of a wall from -half to half that are not in a gap (a gap is where something else stands against the wall). */
function stretches(half: number, gaps: ReadonlyArray<readonly [number, number]>): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  let a = -half;
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (g0 > a) out.push([a, g0]);
    a = Math.max(a, g1);
  }
  if (a < half) out.push([a, half]);
  return out;
}

export function buildHotelLobbyDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 47);
  const { add, box, cyl, sph, torus, disc, blob, pad, wallBox, frame, onWall, rnd } = k;
  const s = createStageKit(k);

  /** A dark board on a wall with a gold frame: the translated sign text is drawn over it. */
  const plaque = (side: Side, along: number, y: number, w: number, h: number, inset = 0.1) => {
    wallBox(side, along, y, inset, w, h, 0.06, '#17120D');
    wallBox(side, along, y + h / 2 - 0.03, inset + 0.04, w, 0.06, 0.03, GOLD);
    wallBox(side, along, y - h / 2 + 0.03, inset + 0.04, w, 0.06, 0.03, GOLD);
    for (const d of [-1, 1]) wallBox(side, along + d * (w / 2 - 0.03), y, inset + 0.04, 0.06, h - 0.12, 0.03, GOLD);
  };
  const lamp = (x: number, y: number, z: number) => {
    cyl(0.035, 0.045, 0.1, '#3B2A1E', x, y + 0.05, z);
    cyl(0.07, 0.1, 0.14, '#F7E7B8', x, y + 0.17, z, { unlit: true });
  };

  // ------------------------------------------------------------------------------------------------ floor: dark marble squares on the cream floor, medallion, runner, rugs
  for (let ix = 0; ix < 2 * HX; ix += 1) for (let iz = 0; iz < 2 * HZ; iz += 1) {
    if ((ix + iz) % 2 === 1) box(0.98, 0.01, 0.98, MARB2, -HX + 0.5 + ix, 0.007, -HZ + 0.5 + iz);
  }
  const MZ = 0.5;
  cyl(3.4, 3.4, 0.01, '#1E2B25', 0, 0.015, MZ);
  cyl(3.0, 3.0, 0.01, '#EADFC8', 0, 0.023, MZ);
  cyl(2.8, 2.8, 0.01, '#1E2B25', 0, 0.031, MZ);
  cyl(2.6, 2.6, 0.01, '#EADFC8', 0, 0.039, MZ);
  for (const [dx, dz, along] of [[0, 0.8, 'z'], [0, -0.8, 'z'], [0.8, 0, 'x'], [-0.8, 0, 'x']] as const) {
    box(along === 'z' ? 0.16 : 1.0, 0.01, along === 'z' ? 1.0 : 0.16, GOLD, dx, 0.047, MZ + dz);
  }
  cyl(0.28, 0.28, 0.02, GOLD, 0, 0.05, MZ);
  box(2.4, 0.02, 7.1, BURG, 0, 0.022, -6.55); // the runner: from the door to the medallion, then on to the desk
  box(2.4, 0.02, 3.05, BURG, 0, 0.022, 5.5);
  for (const sd of [-1, 1]) {
    box(0.07, 0.02, 7.1, GOLD, sd * 1.12, 0.042, -6.55);
    box(0.07, 0.02, 3.05, GOLD, sd * 1.12, 0.042, 5.5);
  }
  k.rug(-6.4, -5.0, 6.4, 2.0, EMER, '#B8955A', 0.026);
  k.rug(6.4, -5.0, 6.4, 2.0, '#5A1B28', '#B8955A', 0.026);
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: MZ, size: [9, 9, 0.12], color: '#FFD98A' });
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: -6, size: [8, 8, 0.08], color: '#FFD98A' });

  // ------------------------------------------------------------------------------------------------ walls: walnut panelling with a gold rail, crown, sconces
  const GAPS: Record<Side, ReadonlyArray<readonly [number, number]>> = {
    north: [[-10.5, -8.3], [-5.4, 5.4], [8.3, 10.5]],
    south: [[-2.9, 2.9]],
    east: [[5.5, 10.5]],
    west: [[2.5, 7.9]],
  };
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    for (const [a, b] of stretches(long / 2 - 0.2, GAPS[side])) {
      wallBox(side, (a + b) / 2, 0.75, 0.1, b - a, 1.5, 0.08, WOOD2);
      wallBox(side, (a + b) / 2, 1.52, 0.12, b - a, 0.07, 0.12, GOLD);
      for (let x = a + 0.8; x <= b - 0.7; x += 1.6) wallBox(side, x, 0.75, 0.16, 1.3, 1.1, 0.04, '#5A3A24');
    }
    wallBox(side, 0, WALL_H - 0.55, 0.1, long, 0.18, 0.2, '#F0E6D0');
    wallBox(side, 0, WALL_H - 0.4, 0.1, long, 0.05, 0.22, GOLD);
  }
  for (const z of [-9.6, -5.0, 0, 5.0]) {
    wallBox('east', z, 2.6, 0.1, 0.16, 0.3, 0.08, GOLD);
    wallBox('east', z, 2.61, 0.14, 0.14, 0.24, 0.05, '#FFE9B0', { unlit: true });
  }

  // west wall: three tall windows with curtains and painted sun
  for (const z of [-7.2, -3.0, 1.2]) {
    wallBox('west', z, 3.45, 0.06, 2.4, 3.7, 0.04, '#FFF3D8', { unlit: true });
    wallBox('west', z, 5.3, 0.1, 2.33, 0.07, 0.1, '#2E241A');
    wallBox('west', z, 1.6, 0.1, 2.33, 0.07, 0.1, '#2E241A');
    for (const sd of [-1, 1]) wallBox('west', z + sd * 1.2, 3.45, 0.1, 0.07, 3.77, 0.1, '#2E241A');
    for (const m of [-0.4, 0.4]) wallBox('west', z + m, 3.45, 0.1, 0.05, 3.7, 0.08, '#2E241A');
    wallBox('west', z, 1.55, 0.16, 2.7, 0.05, 0.26, '#EDE6D8');
    wallBox('west', z, 5.42, 0.1, 2.5, 0.12, 0.14, GOLD);
    for (const sd of [-1, 1]) {
      if (z === 1.2 && sd > 0) continue; // the bookcase stands there
      wallBox('west', z + sd * 1.55, 2.5, 0.24, 0.5, 4.6, 0.2, BURG);
      wallBox('west', z + sd * 1.55, 4.85, 0.24, 0.56, 0.06, 0.26, GOLD);
    }
    add({ shape: 'shaft', x: -HX + 0.2, y: 5.2, z, size: [2.4, 5.0, 4.5, 0.13, 3.6], color: '#FFE2A8', ry: Math.PI / 2 });
  }

  // east wall: two lifts, pictures, a mirror
  {
    wallBox('east', 8.0, 1.8, 0.08, 4.6, 3.6, 0.1, '#2A2018');
    wallBox('east', 8.0, 3.62, 0.09, 4.2, 0.06, 0.12, GOLD);
    for (const sd of [-1, 1]) {
      wallBox('east', 8.0 + sd * 0.82, 1.3, 0.14, 1.5, 2.55, 0.06, '#C8BFA8');
      wallBox('east', 8.0 + sd * 0.82, 2.62, 0.15, 1.5, 0.08, 0.08, GOLD);
      wallBox('east', 8.0 + sd * 0.82, 2.9, 0.15, 0.16, 0.16, 0.03, sd > 0 ? '#38E8A0' : '#FFB020', { unlit: true });
    }
    wallBox('east', 8.0, 1.3, 0.15, 0.04, 2.5, 0.07, '#8A8270');
    wallBox('east', 9.9, 1.2, 0.17, 0.14, 0.34, 0.04, '#1B1B20');
    wallBox('east', 9.9, 1.28, 0.2, 0.06, 0.06, 0.02, '#FFB020', { unlit: true });
    plaque('east', 8.0, 3.98, 2.4, 0.52, 0.1);
    k.framed('east', -6.0, 3.0, 1.1, 1.4, GOLD, 2, 0.12);
    k.framed('east', -1.0, 3.0, 1.1, 1.4, GOLD, 0, 0.12);
    k.framed('east', 3.2, 3.0, 1.1, 1.4, GOLD, 1, 0.12);
    wallBox('east', -8.8, 3.0, 0.1, 1.6, 2.3, 0.05, GOLD);
    wallBox('east', -8.8, 3.0, 0.13, 1.46, 2.16, 0.03, '#CFE4EA');
  }

  // north wall: the key wall, a clock and two brass boards, two doors
  {
    wallBox('north', 0, 2.3, 0.1, 10.4, 4.6, 0.12, '#3A2416');
    for (let r = 0; r < 6; r += 1) for (let c = 0; c < 20; c += 1) {
      wallBox('north', -4.75 + c * 0.5, 0.8 + r * 0.52, 0.2, 0.42, 0.44, 0.06, '#2A1A10');
      if ((r * 7 + c * 3) % 4 !== 0 && c % 2 === 0) wallBox('north', -4.75 + c * 0.5, 0.75 + r * 0.52, 0.26, 0.02, 0.1, 0.02, GOLD);
    }
    for (let c = 0; c <= 20; c += 1) wallBox('north', -5.0 + c * 0.5, 2.2, 0.2, 0.03, 3.2, 0.08, GOLD);
    wallBox('north', 0, 4.55, 0.16, 10.6, 0.1, 0.2, GOLD);
    const cl = onWall('north', 0, 0.2);
    disc(0.5, GOLD, cl.x, 5.3, cl.z, { ry: cl.facing, group: 'north' });
    const cf = onWall('north', 0, 0.23);
    disc(0.43, '#FFF8E8', cf.x, 5.3, cf.z, { ry: cf.facing, group: 'north' });
    wallBox('north', 0, 5.4, 0.26, 0.02, 0.3, 0.015, '#222222');
    wallBox('north', 0.07, 5.26, 0.26, 0.02, 0.22, 0.015, '#222222', { rz: -1.0 });
    plaque('north', -3.3, 5.15, 3.2, 0.8, 0.12);
    plaque('north', 3.3, 5.15, 3.2, 0.8, 0.12);
    for (const sd of [-1, 1]) {
      wallBox('north', sd * 9.4, 1.5, 0.12, 1.8, 3.0, 0.08, WOOD2);
      wallBox('north', sd * 9.4, 1.5, 0.16, 1.5, 2.6, 0.04, '#5A3A24');
      wallBox('north', sd * 9.4, 3.05, 0.1, 1.9, 0.1, 0.1, GOLD);
      const p = onWall('north', sd * 9.4 + sd * 0.6, 0.22);
      sph(0.05, GOLD, p.x, 1.4, p.z, { group: 'north' });
      k.framed('north', sd * 9.4, 4.2, 1.6, 1.0, GOLD, sd > 0 ? 1 : 0, 0.12);
    }
  }

  // south wall: the entrance, a revolving door
  {
    wallBox('south', 0, 1.7, 0.06, 5.4, 3.4, 0.12, '#2A2018');
    wallBox('south', 0, 1.7, 0.14, 5.2, 3.3, 0.03, '#BFE4EC', { unlit: true });
    for (const x of [-2.6, -0.9, 0.9, 2.6]) wallBox('south', x, 1.6, 0.14, 0.06, 3.2, 0.06, GOLD);
    wallBox('south', 0, 3.3, 0.14, 5.4, 0.07, 0.08, GOLD);
    plaque('south', 0, 3.85, 1.9, 0.4, 0.12);
    const rz = -HZ + 1.3;
    cyl(1.2, 1.2, 0.05, '#2A2018', 0, 3.25, rz);
    torus(1.2, 0.03, GOLD, 0, 0.04, rz, { rx: Math.PI / 2 });
    for (const sd of [-1, 1]) {
      box(1.1, 3.1, 0.05, '#9ADCF5', 0, 1.6, rz + sd * 0.58, { unlit: true });
      box(0.05, 3.1, 1.1, '#9ADCF5', sd * 0.58, 1.6, rz, { unlit: true });
    }
    cyl(0.06, 0.06, 3.2, GOLD, 0, 1.6, rz);
    for (const sd of [-1, 1]) s.stanchion(sd * 1.4, -9.2, sd * 1.4, -7.6, 0, GOLD, BURG);
  }

  // ------------------------------------------------------------------------------------------------ columns
  for (const [x, z] of LOBBY_COLUMNS) {
    cyl(0.5, 0.55, 0.25, '#D8CCB0', x, 0.125, z);
    cyl(0.36, 0.4, 5.45, '#EFE5CF', x, 2.975, z);
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      cyl(0.03, 0.03, 4.0, '#E2D5B8', x + Math.cos(a) * 0.38, 2.9, z + Math.sin(a) * 0.38);
    }
    cyl(0.5, 0.36, 0.3, GOLD, x, WALL_H - 0.55, z);
    box(1.1, 0.14, 1.1, '#E2D5B8', x, WALL_H - 0.35, z);
    torus(0.4, 0.03, GOLD, x, 1.1, z, { rx: Math.PI / 2 });
    torus(0.38, 0.03, GOLD, x, 4.6, z, { rx: Math.PI / 2 });
    pad(1.8, 1.8, x, z, 0.22);
  }

  // ------------------------------------------------------------------------------------------------ coffered ceiling and chandeliers
  box(2 * HX, 0.3, 2 * HZ, '#F4ECDA', 0, WALL_H + 0.15, 0, { group: 'ceiling' });
  for (let i = -3; i <= 3; i += 1) box(2 * HX, 0.16, 0.16, '#E2D5B8', 0, WALL_H - 0.08, i * 3.4, { group: 'ceiling' });
  for (let i = -3; i <= 3; i += 1) box(0.16, 0.12, 2 * HZ, '#E2D5B8', i * 3.6, WALL_H - 0.07, 0, { group: 'ceiling' });
  for (let i = -3; i <= 3; i += 1) for (let j = -3; j <= 3; j += 1) box(0.3, 0.02, 0.3, GOLD, i * 3.6, WALL_H - 0.17, j * 3.4, { group: 'ceiling' });
  const chandelier = (x: number, z: number, r: number, y: number, n: number) => {
    const o = { group: 'ceiling' as const };
    cyl(0.02, 0.02, WALL_H - y - 0.2, '#444444', x, (WALL_H + y) / 2 - 0.1, z, o);
    torus(r, 0.05, GOLD, x, y, z, { ...o, rx: Math.PI / 2 });
    torus(r * 0.55, 0.04, GOLD, x, y + 0.35, z, { ...o, rx: Math.PI / 2 });
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      cyl(0.03, 0.03, 0.18, '#F6EEDC', px, y + 0.12, pz, o);
      sph(0.055, '#FFF4D0', px, y + 0.26, pz, { ...o, unlit: true });
      for (let c = 0; c < 2; c += 1) sph(0.035, '#DCEBFF', px, y - 0.12 - c * 0.2, pz, { ...o, unlit: true });
    }
    sph(0.12, '#FFF4D0', x, y + 0.4, z, { ...o, unlit: true });
    cyl(0, 0.18, 0.5, '#DCEBFF', x, y - 0.35, z, { ...o, unlit: true });
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [r * 3.2, r * 3.2, 0.1], color: '#FFD98A' });
  };
  chandelier(0, 0.5, 1.9, 4.6, 16);
  chandelier(-8, -2, 1.0, 4.9, 10);
  chandelier(8, -2, 1.0, 4.9, 10);
  chandelier(0, -6.5, 0.8, 5.0, 8);
  chandelier(0, 7.2, 0.9, 5.0, 8);

  // ------------------------------------------------------------------------------------------------ the reception desk
  {
    const dz = LOBBY_DESK.z;
    box(LOBBY_DESK.w, 1.05, LOBBY_DESK.d, '#3E2616', 0, 0.525, dz);
    box(8.3, 0.08, 1.8, '#F2ECDD', 0, 1.09, dz);
    for (let i = 0; i < 9; i += 1) box(0.8, 0.8, 0.03, '#5A3A24', -3.6 + i * 0.9, 0.5, dz - 0.76);
    box(8.0, 0.06, 0.04, GOLD, 0, 1.02, dz - 0.78);
    box(8.0, 0.06, 0.04, GOLD, 0, 0.1, dz - 0.78);
    box(8.3, 0.04, 0.5, '#E8DFC8', 0, 1.15, dz - 0.65);
    for (const x of [-2.4, 0, 2.4]) {
      box(0.5, 0.34, 0.03, '#15161C', x, 1.4, dz + 0.3);
      box(0.1, 0.18, 0.1, '#15161C', x, 1.22, dz + 0.35);
    }
    cyl(0.07, 0.07, 0.05, GOLD, -0.9, 1.155, dz - 0.15);
    sph(0.03, GOLD, -0.9, 1.2, dz - 0.15);
    cyl(0.16, 0.12, 0.34, '#F4F8FF', 3.4, 1.3, dz - 0.1);
    for (let i = 0; i < 9; i += 1) sph(0.1, ['#E04A8F', '#FFF1D0', '#F29A4A'][i % 3]!, 3.4 + (i % 3 - 1) * 0.08, 1.55 + (i % 4) * 0.05, dz - 0.1 + (Math.floor(i / 3) - 1) * 0.08);
    lamp(-3.5, 1.13, dz - 0.3);
    lamp(3.6, 1.13, dz + 0.5);
    box(0.3, 0.02, 0.2, '#FFFFFF', -1.6, 1.14, dz - 0.05);
    box(0.3, 0.02, 0.2, '#FFFFFF', 1.8, 1.14, dz);
    s.person(-2.4, 8.9, Math.PI, { body: '#1F2A44', legs: '#1B1B22', hair: '#2A1A12' });
    s.person(2.4, 8.9, Math.PI, { body: '#1F2A44', legs: '#1B1B22', hair: '#C9A15A' });
    s.person(-0.6, 6.5, 0, { body: '#C9566F', legs: '#2A2D3E', hair: '#2A1A12' });
    s.person(0.4, 6.4, 0, { body: '#3E6FB0', legs: '#33384A', hair: '#6B4128' });
    for (const [x, z, c] of [[-1.3, 6.2, '#7A1F2E'], [1.2, 6.0, '#1F3A5A']] as const) {
      box(0.5, 0.7, 0.28, c, x, 0.35, z);
      box(0.3, 0.04, 0.04, '#222222', x, 0.74, z);
    }
    pad(9.4, 3.4, 0, 7.9, 0.28);
  }

  // ------------------------------------------------------------------------------------------------ west island: palm garden; east island: piano on a dais
  const palm = (x: number, z: number, h: number) => {
    cyl(0.1, 0.16, h, '#6B4A2A', x, 0.58 + h / 2, z);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      box(0.22, 0.03, 1.5, i % 2 ? '#2F7A45' : '#3E9456', x + Math.sin(a) * 0.7, 0.58 + h + 0.0 - 0.1, z + Math.cos(a) * 0.7, { ry: a, rx: -0.45 });
    }
    sph(0.15, '#5A4020', x, 0.58 + h - 0.1, z);
  };
  {
    box(4.0, 0.55, 4.0, '#E9E0CC', -8, 0.275, -2);
    box(3.76, 0.08, 3.76, '#2B1D12', -8, 0.54, -2);
    for (const [x, z, h] of [[-8.6, -2.5, 3.0], [-7.3, -1.4, 2.5], [-8.9, -0.9, 2.1]] as const) palm(x, z, h);
    for (let i = 0; i < 14; i += 1) sph(0.28 + rnd() * 0.12, i % 3 ? '#3F7E4D' : '#56995F', -9.6 + (i % 5) * 0.8 + rnd() * 0.3, 0.86 + rnd() * 0.15, -3.6 + Math.floor(i / 5) * 1.0 + rnd() * 0.4);
    for (let i = 0; i < 5; i += 1) sph(0.07, ['#E04A8F', '#F29A4A', '#FFF1D0'][i % 3]!, -9.4 + i * 0.7, 1.08, -3.4 + (i % 3) * 1.2);
    pad(5.2, 5.2, -8, -2, 0.26);
  }
  {
    box(4.0, 0.16, 4.0, '#3E1620', 8, 0.08, -2);
    box(3.8, 0.02, 3.8, '#5A1B28', 8, 0.17, -2);
    const f = frame(8.2, 0.18, -2.9, 0);
    f.box(1.4, 0.2, 2.0, '#0A0A0E', 0, 0.82, 1.0);
    f.box(0.9, 0.2, 1.0, '#0A0A0E', -0.35, 0.82, 1.9);
    f.box(1.4, 0.04, 2.0, '#0A0A0E', 0.35, 1.3, 1.0, { rz: 0.7 });
    f.cyl(0.015, 0.015, 0.6, GOLD, 0.45, 1.0, 1.0);
    f.box(1.1, 0.06, 0.4, '#F5F5EE', 0, 0.96, 0.05);
    for (let i = 0; i < 12; i += 1) f.box(0.04, 0.03, 0.16, '#111111', -0.5 + i * 0.09, 1.0, 0.05);
    for (const [x, ff] of [[-0.55, 1.6], [0.55, 1.6], [0, 0.2]] as const) f.cyl(0.05, 0.05, 0.72, '#0A0A0E', x, 0.36, ff);
    f.cyl(0.25, 0.25, 0.08, '#2A1A10', 0, 0.5, -0.55);
    f.cyl(0.05, 0.05, 0.4, '#2A1A10', 0, 0.25, -0.55);
    s.person(8.2, -3.45, 0, { body: '#1B1B22', legs: '#1B1B22', hair: '#2A1A12', sit: true, y: 0.18 });
    s.person(9.9, -1.0, -2.3, { body: '#7B5AA6', legs: '#2A2D3E', hair: '#B04A8A', y: 0.18 });
    for (const [x, z] of [[6.5, -3.5], [6.5, -0.5], [9.5, -3.6]] as const) {
      cyl(0.2, 0.18, 0.5, '#E2D5B8', x, 0.43, z);
      cyl(0.02, 0.02, 0.12, '#FFE9A8', x, 0.74, z, { unlit: true });
    }
    pad(5.2, 5.2, 8, -2, 0.26);
  }

  // armchairs (their seat cushions are the layout's seats), side tables with lamps
  const armchair = (x: number, z: number, c: string, c2: string) => {
    const f = frame(x, 0, z, 0);
    f.box(0.95, 0.22, 0.85, c, 0, 0.3, 0);
    f.box(0.8, 0.14, 0.62, c2, 0, 0.46, 0.04);
    f.box(0.93, 0.66, 0.2, c, 0, 0.72, -0.35);
    for (const sd of [-1, 1]) {
      f.box(0.16, 0.34, 0.8, c, sd * 0.5, 0.5, 0);
      f.box(0.06, 0.12, 0.06, GOLD, sd * 0.38, 0.06, 0.32);
      f.box(0.06, 0.12, 0.06, GOLD, sd * 0.38, 0.06, -0.32);
    }
    pad(1.5, 1.4, x, z, 0.22);
  };
  for (const seat of layout.seats) if (seat.id.startsWith('l')) armchair(seat.x, seat.z, EMER, '#2A7A62');
  for (const seat of layout.seats) if (seat.id.startsWith('m')) armchair(seat.x, seat.z, BURG, '#9A3040');
  for (const x of [-7, -5, 7, 9]) {
    cyl(0.32, 0.3, 0.04, '#2A1A10', x, 0.55, -5.1);
    cyl(0.04, 0.05, 0.54, GOLD, x, 0.27, -5.1);
    lamp(x, 0.57, -5.1);
  }

  // ------------------------------------------------------------------------------------------------ the game corner: a bookcase and a standing chess table
  {
    [0.5, 1.3, 2.1, 2.9, 3.7].forEach((y, r) => {
      wallBox('west', 5.2, y, 0.3, 5.0, 0.05, 0.5, '#5A3A24');
      for (let i = 0; i < 24; i += 1) {
        const hh = 0.28 + (((i * 37 + r * 11) % 22) / 22) * 0.22;
        wallBox('west', 2.8 + i * 0.205, y + 0.025 + hh / 2, 0.28, 0.17, hh, 0.3, ['#7A1F2E', '#1F3A5A', '#2F5A3A', '#B8955A', '#4A2E1C', '#6A4A8A'][(i * 5 + r) % 6]!);
      }
    });
    for (const along of [2.6, 7.8]) wallBox('west', along, 2.1, 0.3, 0.1, 4.2, 0.5, '#5A3A24');
    plaque('west', 5.2, 4.55, 2.2, 0.48, 0.1);
    const cx = -8;
    const cz = 5;
    cyl(0.55, 0.5, 0.05, '#1B1410', cx, 1.04, cz);
    cyl(0.07, 0.1, 1.0, '#1B1410', cx, 0.5, cz);
    cyl(0.32, 0.36, 0.05, '#1B1410', cx, 0.025, cz);
    for (let i = 0; i < 8; i += 1) for (let j = 0; j < 8; j += 1) box(0.075, 0.012, 0.075, (i + j) % 2 ? '#3A2416' : '#E8D9B8', cx - 0.26 + i * 0.075 + 0.04, 1.0715, cz - 0.26 + j * 0.075 + 0.04);
    for (let i = 0; i < 10; i += 1) cyl(0.02, 0.025, 0.07 + (i % 3) * 0.02, i < 5 ? '#F2E8D0' : '#241A12', cx - 0.18 + (i % 5) * 0.07, 1.115, cz - 0.15 + (i < 5 ? 0 : 0.28));
    s.person(cx, 4.1, 0, { body: '#6B8E5A', legs: '#33384A', hair: '#2A1A12' });
    s.person(cx, 5.9, Math.PI, { body: '#3E6FB0', legs: '#33384A', hair: '#C9A15A' });
    cyl(0.02, 0.02, 1.7, GOLD, -10.8, 0.85, 7.2);
    cyl(0.2, 0.28, 0.3, '#F7E7B8', -10.8, 1.75, 7.2, { unlit: true });
    cyl(0.14, 0.16, 0.03, GOLD, -10.8, 0.015, 7.2);
    pad(1.8, 1.8, cx, cz, 0.22);
  }

  // ------------------------------------------------------------------------------------------------ doorman, bellhop with a luggage cart, plants, guests
  {
    const f = frame(LOBBY_CART.x, 0, LOBBY_CART.z, Math.PI / 2);
    f.box(1.2, 0.04, 0.7, GOLD, 0, 0.2, 0);
    for (const [x, z] of [[-0.55, -0.3], [0.55, -0.3], [-0.55, 0.3], [0.55, 0.3]] as const) f.cyl(0.05, 0.05, 0.05, '#222222', x, 0.05, z);
    for (const sd of [-1, 1]) f.cyl(0.015, 0.015, 1.3, GOLD, sd * 0.6, 0.85, 0);
    f.box(0.75, 0.55, 0.32, '#7A1F2E', -0.2, 0.5, 0);
    f.box(0.55, 0.42, 0.3, '#1F3A5A', 0.2, 1.0, 0);
    f.box(0.4, 0.3, 0.26, '#5A3A24', -0.2, 0.9, 0);
    s.person(LOBBY_CART.x, LOBBY_CART.z + 1.2, Math.PI, { body: '#7A1F2E', legs: '#1B1B22', hair: '#2A1A12' });
  }
  for (const [x, z] of LOBBY_PLANTS) k.plant(x, z, 1.5);
  [[0.0, -4.0, 0, '#6B8E5A', '#2A1A12'], [1.2, -3.0, Math.PI, '#E8B84A', '#6B4128'], [-1.6, -6.5, 0, '#D9684A', '#C9A15A'], [3.4, 4.2, Math.PI / 2, '#44A8A0', '#1A1A1A'], [-3.4, 5.5, -Math.PI / 2, '#B0B6C4', '#6B4128'], [10.6, 6.2, -Math.PI / 2, '#C9566F', '#2A1A12']]
    .forEach(([x, z, rot, c, h]) => s.person(x as number, z as number, rot as number, { body: c as string, legs: '#2A2D3E', hair: h as string }));

  // ------------------------------------------------------------------------------------------------ seat boards and shadows
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised: [] }, seat.x, seat.z);
    box(0.5, 0.05, 0.5, seat.id.startsWith('l') ? '#2A7A62' : '#9A3040', seat.x, gy + 0.42, seat.z);
    blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }

  const signs: DecorSign[] = [
    { id: 'lobby-desk', x: -3.3, y: 5.15, z: HZ - 0.12, within: 45, group: 'north' },
    { id: 'lobby-hotel', x: 3.3, y: 5.15, z: HZ - 0.12, within: 45, group: 'north' },
    { id: 'lobby-lift', x: HX - 0.1, y: 3.98, z: 8.0, within: 35, group: 'east' },
    { id: 'lobby-door', x: 0, y: 3.85, z: -HZ + 0.12, within: 30, group: 'south' },
    { id: 'lobby-games', x: -HX + 0.1, y: 4.55, z: 5.2, within: 30, group: 'west' },
  ];

  return {
    venueId: 'hotel-lobby',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised: [],
    seatHeight: 0.53,
    signs,
    palette: { floor: '#E9E0CC', wall: CREAM, fog: '#17130F' },
    fog: { near: 60, far: 120 },
    light: { sky: '#FFEBD0', ground: '#6A5A48', skyIntensity: 1.7, sun: '#FFE0A8', sunIntensity: 1.0 },
  };
}
