import {
  CLUB_BAR,
  CLUB_BOOTH_X,
  CLUB_BOOTH_Z,
  CLUB_PLATFORMS,
  CLUB_RISER,
  CLUB_TABLE,
} from '../../../engine/layouts/nightclub.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import { createStageKit, NEON } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The nightclub, dressed: a 28 m by 28 m club with a floor of 12 by 12 glowing tiles, a DJ booth on a riser in front of a video wall and two LED columns,
 * truss rigs with light cans, painted beams and lasers, a mirror ball with its light spots, a bar along the south wall with a lit back bar,
 * the entrance with its velvet ropes and two bouncers, two VIP platforms with two booths each, and about 30 dancers.
 * Light is painted (beams, glows, unlit tiles and panels): the game has no shadow maps and no point lights.
 * Engine coordinates; the DJ booth is at +z, the bar at -z. The booth seats are generated from the layout.
 */

const HX = 14;
const HZ = 14;
const WALL_H = 7;
const { mag: MAG, cya: CYA, amb: AMB, vio: VIO, lim: LIM, blu: BLU } = NEON;
const PAL = [MAG, VIO, BLU, CYA, LIM, AMB];
const TRIM = '#14151E';
const GOLD = '#C9A24A';
const VIDEO_STOPS = ['#2B0A6E', '#5E0F90', '#B4137A', '#E0407A', '#FF8A3C'];

export function buildNightclubDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 83);
  const { add, box, cyl, sph, blob, pad, wallBox, frame, rnd } = k;
  const s = createStageKit(k);
  const raised = [...CLUB_PLATFORMS];

  /** A dark board on a wall with a glowing frame: the translated sign text is drawn over it. */
  const neonBoard = (side: Side, along: number, y: number, w: number, h: number, color: string, inset = 0.3) => {
    wallBox(side, along, y, inset, w, h, 0.06, '#05050A');
    wallBox(side, along, y + h / 2 - 0.03, inset + 0.04, w, 0.06, 0.03, color, { unlit: true });
    wallBox(side, along, y - h / 2 + 0.03, inset + 0.04, w, 0.06, 0.03, color, { unlit: true });
    for (const d of [-1, 1]) wallBox(side, along + d * (w / 2 - 0.03), y, inset + 0.04, 0.06, h, 0.03, color, { unlit: true });
  };

  // ------------------------------------------------------------------------------------------------ the dance floor: 12 by 12 tiles, a colour wave out from the middle
  for (let ix = 0; ix < 12; ix += 1) for (let iz = 0; iz < 12; iz += 1) {
    const x = -5.5 + ix;
    const z = -7.5 + iz;
    const dark = (ix + iz) % 2 === 1;
    const c = PAL[Math.floor(Math.hypot(x, z + 1.5) * 0.9 + (dark ? 0.5 : 0)) % PAL.length]!;
    box(0.94, 0.03, 0.94, dark ? '#10121C' : c, x, 0.016, z, dark ? {} : { unlit: true });
  }
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: -2, size: [14, 14, 0.12], color: VIO });

  // ------------------------------------------------------------------------------------------------ walls: trim, LED strips, slats, neon
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = 2 * HX;
    wallBox(side, 0, 0.08, 0.08, long, 0.16, 0.12, TRIM);
    wallBox(side, 0, WALL_H - 0.07, 0.07, long, 0.14, 0.14, TRIM);
  }
  for (const side of ['west', 'east', 'south'] as const) {
    const c = side === 'west' ? VIO : side === 'east' ? CYA : MAG;
    wallBox(side, 0, 1.2, 0.07, 2 * HX - 0.4, 0.06, 0.05, c, { unlit: true });
    wallBox(side, 0, 3.4, 0.07, 2 * HX - 0.4, 0.05, 0.05, '#9AA8FF', { unlit: true });
  }
  for (const side of ['west', 'east'] as const) {
    for (let i = -5; i <= 5; i += 1) wallBox(side, i * 2.3, 2.3, 0.1, 0.12, 2.2, 0.08, i % 2 ? '#262A3C' : '#1B1E2C');
  }
  neonBoard('south', 0, 4.6, 3.0, 1.1, MAG, 0.4);

  // ------------------------------------------------------------------------------------------------ the DJ booth, video wall and LED columns (north)
  wallBox('north', 0, 3.1, 0.9, 12.2, 4.8, 0.3, '#0B0B10');
  for (let i = 0; i < 5; i += 1) wallBox('north', 0, 3.1 + 2.15 - 0.86 * (i + 0.5), 1.06, 11.6, 0.86, 0.02, VIDEO_STOPS[i]!, { unlit: true });
  for (let i = 0; i < 30; i += 1) {
    const bh = 0.3 + (((i * 53) % 17) / 17) * 1.1;
    wallBox('north', -5.5 + i * 0.38, 3.1 - 2.15 + bh / 2, 1.1, 0.22, bh, 0.02, '#FFD9F0', { unlit: true });
  }
  for (const sd of [-1, 1]) {
    wallBox('north', sd * 7.0, 3.0, 0.9, 0.7, 5.2, 0.3, '#0B0B10');
    wallBox('north', sd * 7.0, 3.0, 1.08, 0.5, 4.8, 0.04, sd > 0 ? CYA : MAG, { unlit: true });
  }
  box(CLUB_RISER.w, CLUB_RISER.height, CLUB_RISER.d, '#14151E', 0, CLUB_RISER.height / 2, CLUB_RISER.z);
  box(CLUB_RISER.w - 0.04, 0.03, CLUB_RISER.d - 0.04, '#242736', 0, CLUB_RISER.height + 0.016, CLUB_RISER.z);
  for (let i = 0; i < 22; i += 1) box(0.3, 0.5, 0.04, PAL[i % 6]!, -4.0 + i * 0.38, 0.35, CLUB_RISER.z - CLUB_RISER.d / 2 - 0.02, { unlit: true });
  box(CLUB_RISER.w, 0.06, 0.06, '#FFFFFF', 0, 0.7, CLUB_RISER.z - CLUB_RISER.d / 2 - 0.03, { unlit: true });
  box(3.4, 1.0, 0.9, '#0F1016', 0, 1.2, 10.3);
  box(3.2, 0.05, 1.0, '#2A2D3A', 0, 1.72, 10.3);
  for (const x of [-1.0, 1.0]) {
    box(0.55, 0.07, 0.55, '#1C1D24', x, 1.78, 10.25);
    cyl(0.2, 0.2, 0.02, CYA, x, 1.83, 10.25, { unlit: true });
  }
  box(0.5, 0.09, 0.5, '#15161C', 0, 1.78, 10.25);
  for (let i = 0; i < 6; i += 1) box(0.05, 0.02, 0.2, PAL[i]!, -0.16 + i * 0.065, 1.84, 10.2, { unlit: true });
  box(0.6, 0.02, 0.4, '#D0D3DA', 1.5, 1.8, 10.0);
  s.person(0, 10.95, Math.PI, { body: '#1B1B22', legs: '#1B1B22', y: 0.7, hair: '#EAEAEA' });
  s.person(-2.8, 11.3, Math.PI, { body: '#E04A8F', legs: '#1B1B22', y: 0.7, hair: '#1A1A1A' });
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i += 1) s.speaker(sd * 5.6, 0.4 + i * 0.85, 10.2, Math.PI, 1.0, 0.8, 0.8);
  s.truss(-5, 9.6, 5, 9.6, 5.8);
  s.truss(-5, 12.6, 5, 12.6, 5.6);
  for (const x of [-5, 5]) for (const z of [9.6, 12.6]) box(0.3, 5.8, 0.3, '#9EA3AF', x, 2.9, z);
  [-4, -2, 0, 2, 4].forEach((x, i) => {
    s.par(x, 5.6, 9.6, PAL[i % 6]!);
    s.beam(x, 5.0, 9.6, x * 1.3 + (i % 2 ? 2 : -2), 0, -3 - (i % 3) * 2, PAL[(i + 2) % 6]!, 0.9, 0.2);
  });

  // ------------------------------------------------------------------------------------------------ the rig over the dance floor, mirror ball, lasers
  {
    const TY = 5.4;
    s.truss(-6.4, -8.2, 6.4, -8.2, TY);
    s.truss(-6.4, 4.6, 6.4, 4.6, TY);
    s.truss(-6.4, -8.2, -6.4, 4.6, TY);
    s.truss(6.4, -8.2, 6.4, 4.6, TY);
    s.truss(-6.4, -1.8, 6.4, -1.8, TY);
    for (const [x, z] of [[-6.4, -8.2], [6.4, -8.2], [-6.4, 4.6], [6.4, 4.6]] as const) box(0.3, TY, 0.3, '#9EA3AF', x, TY / 2, z);
    [-5, -2.5, 0, 2.5, 5].forEach((x, i) => {
      s.par(x, TY - 0.25, -8.2, PAL[i % 6]!);
      s.beam(x, TY - 0.8, -8.2, x * 0.5, 0, 1.0 - (i % 2) * 3, PAL[i % 6]!, 1.0, 0.2);
      s.par(x, TY - 0.25, 4.6, PAL[(i + 3) % 6]!);
      s.beam(x, TY - 0.8, 4.6, x * 0.5, 0, -3.0 - (i % 2) * 2, PAL[(i + 3) % 6]!, 1.0, 0.2);
    });
    for (const sd of [-1, 1]) {
      s.par(sd * 6.4, TY - 0.25, -1.8, PAL[(sd + 3) % 6]!);
      s.beam(sd * 6.4, TY - 0.8, -1.8, sd * 1.2, 0, -1.8, PAL[(sd + 4) % 6]!, 1.0, 0.18);
    }
    cyl(0.015, 0.015, 1.2, '#444444', 0, TY + 0.6 - 0.9, -1.8, { group: 'ceiling' });
    sph(0.62, '#A9B0C4', 0, 4.7, -1.8, { unlit: true, group: 'ceiling' });
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      box(0.12, 0.12, 0.12, '#FFFFFF', Math.cos(a) * 0.55, 4.7 + Math.sin(a * 2) * 0.35, -1.8 + Math.sin(a) * 0.55, { unlit: true, group: 'ceiling', ry: a });
    }
    for (let i = 0; i < 40; i += 1) {
      const a = rnd() * 6.28;
      const r = 1.5 + rnd() * 5.5;
      const w = 0.4 + rnd() * 0.4;
      add({ shape: 'glow', x: Math.cos(a) * r, y: FLOOR_Y + 0.004, z: -1.8 + Math.sin(a) * r * 0.9, size: [w, w, 0.5], color: PAL[i % 6]! });
    }
    for (let i = 0; i < 11; i += 1) s.laser(-1 + i * 0.2, 5.3, 12.5, -11 + i * 2.2, 3.4 - (i % 3) * 0.6, -4 - (i % 2) * 4, i % 2 ? LIM : MAG);
  }

  // ------------------------------------------------------------------------------------------------ the bar (south wall)
  {
    const bz = CLUB_BAR.z;
    box(13.0, 1.1, 1.3, '#16171F', 0, 0.55, bz);
    box(CLUB_BAR.w, 0.07, CLUB_BAR.d, '#2D3040', 0, 1.13, bz);
    for (let i = 0; i < 24; i += 1) box(0.5, 0.8, 0.03, PAL[(i + 1) % 6]!, -6.1 + i * 0.53, 0.55, bz + 0.67, { unlit: true });
    box(13.0, 0.04, 0.04, '#FFFFFF', 0, 1.1, bz + 0.7, { unlit: true });
    box(12.6, 3.4, 0.4, '#0C0D12', 0, 1.7, -13.7, { group: 'south' });
    const BOTTLE = ['#2D9F7B', '#E8B84A', '#B3262E', '#3E6FB0', '#C9A24A', '#E8E8EC'];
    [1.3, 1.9, 2.5, 3.1].forEach((y, row) => {
      box(12.4, 0.04, 0.4, '#2A2D3A', 0, y, -13.45, { group: 'south' });
      box(12.4, 0.05, 0.04, row % 2 ? MAG : VIO, 0, y - 0.09, -13.2, { unlit: true, group: 'south' });
      for (let i = 0; i < 15; i += 1) s.bottle(-5.9 + i * 0.84, y + 0.02, -13.45, BOTTLE[(i + row * 2) % 6]!);
    });
    neonBoard('south', -4.2, 5.1, 3.0, 1.1, CYA, 0.4);
    neonBoard('south', 4.2, 5.1, 3.4, 0.9, AMB, 0.4);
    for (let i = 0; i < 8; i += 1) {
      const x = -5.6 + i * 1.6;
      cyl(0.22, 0.22, 0.07, i % 2 ? '#1C1D26' : '#B3262E', x, 0.78, -10.7);
      cyl(0.03, 0.03, 0.74, '#999999', x, 0.39, -10.7);
      k.torus(0.17, 0.012, '#999999', x, 0.3, -10.7, { rx: Math.PI / 2 });
    }
    s.person(-2.0, -12.6, 0, { body: '#1B1B22', legs: '#1B1B22', hair: '#C9A15A' });
    s.person(3.0, -12.6, 0, { body: '#E04A8F', legs: '#1B1B22', hair: '#2A1A12' });
    [[-5.6, 5], [-2.4, 2], [0.8, 4], [4.0, 0]].forEach(([x, i]) => s.person(x!, -10.7, Math.PI, { sit: true, body: ['#C9566F', '#7B5AA6', '#E8B84A', '#3E6FB0', '#44A8A0', '#D9684A'][i! % 6]!, hair: '#2A1A12', y: 0.1 }));
    for (let i = 0; i < 6; i += 1) cyl(0.04, 0.03, 0.12, '#DDEBEE', -5 + i * 2.1, 1.23, -11.7);
    pad(14, 3.6, 0, bz - 0.3, 0.26);
  }

  // ------------------------------------------------------------------------------------------------ the entrance (south-east corner)
  {
    wallBox('south', 12, 1.5, 0.2, 1.8, 3.0, 0.2, '#101119');
    wallBox('south', 12, 1.4, 0.32, 1.5, 2.6, 0.02, '#2F4E86', { unlit: true });
    neonBoard('south', 12, 3.4, 2.0, 0.6, CYA, 0.5);
    s.stanchion(10.3, -11.8, 10.3, -9.6);
    s.stanchion(10.3, -9.6, 12.8, -9.6);
    s.person(11.0, -12.6, Math.PI, { body: '#1B1B22', legs: '#1B1B22', hair: '#1A1A1A' });
    s.person(13.0, -11.6, Math.PI, { body: '#1B1B22', legs: '#1B1B22', hair: '#6B4128' });
    box(0.9, 1.1, 0.6, '#2C2F3C', 12.2, 0.55, -11.0);
    box(0.3, 0.2, 0.1, LIM, 12.2, 1.2, -11.1, { unlit: true });
    add({ shape: 'glow', x: 12, y: FLOOR_Y + 0.004, z: -12, size: [4, 4, 0.14], color: '#4A78C8' });
  }

  // ------------------------------------------------------------------------------------------------ the VIP platforms with two booths each
  for (const sd of [-1, 1]) {
    const tint = sd < 0 ? VIO : CYA;
    const side: Side = sd < 0 ? 'west' : 'east';
    box(2.5, 0.18, 8.2, '#16171F', sd * 12.65, 0.09, -4.7);
    CLUB_BOOTH_Z.forEach((zc, bi) => {
      const f = frame(sd * CLUB_BOOTH_X, 0.18, zc, -sd * (Math.PI / 2));
      f.box(2.8, 0.34, 0.9, '#5A1730', 0, 0.17, 0);
      f.box(2.8, 0.6, 0.22, '#4A1228', 0, 0.64, -0.4);
      for (const dx of [-0.7, 0.7]) f.box(1.2, 0.16, 0.8, '#6B1D3A', dx, 0.42, 0.04);
      for (let i = -2; i <= 2; i += 1) f.box(0.05, 0.5, 0.02, GOLD, i * 0.5, 0.64, -0.285);
      f.box(CLUB_TABLE.w, 0.07, CLUB_TABLE.d, '#0F1016', 0, 0.55, CLUB_TABLE.dx);
      for (const dx of [-0.55, 0.55]) f.cyl(0.05, 0.05, 0.5, GOLD, dx, 0.27, CLUB_TABLE.dx);
      f.cyl(0.13, 0.1, 0.3, '#C8CCD4', 0.3, 0.74, CLUB_TABLE.dx);
      f.cyl(0.035, 0.04, 0.2, '#2D9F7B', 0.3, 0.98, CLUB_TABLE.dx, { unlit: true });
      for (const dx of [-0.4, -0.1]) f.cyl(0.04, 0.03, 0.12, '#DDEBEE', dx, 0.65, CLUB_TABLE.dx);
      f.cyl(0.012, 0.012, 0.4, '#FFE9A8', -0.55, 0.8, CLUB_TABLE.dx + 0.1, { unlit: true });
      add({ shape: 'glow', x: sd * 11.4, y: 0.18 + FLOOR_Y + 0.004, z: zc, size: [3.6, 3.0, 0.14 + bi * 0.02], color: tint });
    });
    wallBox(side, -4.7, 3.8, 0.14, 8.2, 0.08, 0.05, tint, { unlit: true });
    wallBox(side, -4.7, 0.5, 0.14, 8.2, 0.08, 0.05, tint, { unlit: true });
    neonBoard(side, -4.7, 5.0, 2.6, 0.92, '#FFC857', 0.25);
    s.stanchion(sd * 11.4, 0.4, sd * 13.0, 0.4);
    s.stanchion(sd * 9.8, -9.2, sd * 11.4, -9.2);
  }

  // ------------------------------------------------------------------------------------------------ the dancers
  const placed: Array<readonly [number, number]> = [];
  for (let i = 0; i < 30; i += 1) {
    const a = rnd() * 6.28;
    const r = 0.8 + rnd() * 4.8;
    const x = Math.cos(a) * r * 1.1;
    const z = -2.4 + Math.sin(a) * r * 1.2;
    if (z > 7.5) continue;
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.95)) continue; // two bodies never share a space
    placed.push([x, z]);
    s.fan(x, z, a + Math.PI + (rnd() - 0.5), i + 3, { up: i % 3 !== 0, glow: i % 4 === 0 ? PAL[i % 6]! : null });
  }

  // ------------------------------------------------------------------------------------------------ roof, seat boards and shadows, painted shade
  box(2 * HX, 0.3, 2 * HZ, '#0C0C12', 0, WALL_H + 0.15, 0, { group: 'ceiling' });
  for (let i = -3; i <= 3; i += 1) box(2 * HX, 0.05, 0.05, i % 2 ? CYA : MAG, 0, WALL_H - 0.1, i * 3.8, { unlit: true, group: 'ceiling' });
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised }, seat.x, seat.z);
    box(0.5, 0.05, 0.5, '#6B1D3A', seat.x, gy + 0.42, seat.z);
    blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }
  pad(9.6, 4.4, 0, CLUB_RISER.z - 0.4, 0.3);

  const signs: DecorSign[] = [
    { id: 'club-dj', x: 0, y: 4.8, z: HZ - 1.0, within: 45, group: 'north' },
    { id: 'club-bar', x: -4.2, y: 5.1, z: -HZ + 0.4, within: 35, group: 'south' },
    { id: 'club-cocktails', x: 4.2, y: 5.1, z: -HZ + 0.4, within: 35, group: 'south' },
    { id: 'club-night', x: 0, y: 4.6, z: -HZ + 0.4, within: 35, group: 'south' },
    { id: 'club-door', x: 12, y: 3.4, z: -HZ + 0.5, within: 30, group: 'south' },
    { id: 'club-vip', x: -HX + 0.25, y: 5.0, z: -4.7, within: 30, group: 'west' },
    { id: 'club-vip-east', x: HX - 0.25, y: 5.0, z: -4.7, within: 30, group: 'east' },
  ];

  return {
    venueId: 'nightclub',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised,
    seatHeight: 0.5,
    signs,
    palette: { floor: '#191B26', wall: '#2C2F44', fog: '#07070C' },
    fog: { near: 45, far: 100 },
    light: { sky: '#A8AAF0', ground: '#40405C', skyIntensity: 1.8, sun: '#C8CCFF', sunIntensity: 0.9 },
  };
}
