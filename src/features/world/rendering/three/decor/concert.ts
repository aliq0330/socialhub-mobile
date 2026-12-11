import {
  CONCERT_BAR,
  CONCERT_FOH,
  CONCERT_GATE,
  CONCERT_MERCH,
  CONCERT_PIT_BARRIER,
  CONCERT_STAGE,
  CONCERT_VIP_PODIUMS,
  CONCERT_VIP_X,
  CONCERT_VIP_Z,
} from '../../../engine/layouts/concertArena.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import { createStageKit, NEON } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The concert arena, dressed: a 40 m by 40 m hall with a lit stage at the far end (LED back wall and side screens, drums, DJ table, singer and guitarist),
 * a rig of trusses with light cans, painted beams and lasers, line-array speakers, a crowd barrier with a photo pit, about 75 people in the crowd,
 * the mixing tower, a bar on the west wall, a merch stand on the east wall, and two VIP wings on a low podium on each side of the gate.
 * Light is painted (beams, glows, unlit panels): the game has no shadow maps and no point lights.
 * Engine coordinates; the gate is at -z, the stage at +z. The VIP seats are generated from the layout.
 */

const HX = 20;
const HZ = 20;
const WALL_H = 15;
const SY = CONCERT_STAGE.height;
const SZ = CONCERT_STAGE.z;
const { mag: MAG, cya: CYA, amb: AMB, vio: VIO, lim: LIM } = NEON;
const TRIM = '#14151E';
const GOLD = '#C9A24A';

/** Three-stop vertical gradient of the LED walls, from the top (violet) through magenta to orange, sampled at t = 0..1. */
const LED_STOPS = ['#1A0B4A', '#52156E', '#8A1F6E', '#C24A62', '#FF7A3C'];
const ledAt = (t: number) => LED_STOPS[Math.min(LED_STOPS.length - 1, Math.floor(t * LED_STOPS.length))]!;

export function buildConcertDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 71);
  const { add, box, cyl, sph, disc, blob, pad, onWall, wallBox, frame, rnd } = k;
  const s = createStageKit(k);
  const raised = [...CONCERT_VIP_PODIUMS];

  /** A dark board on a wall with a glowing frame: the translated sign text is drawn over it. */
  const neonBoard = (side: Side, along: number, y: number, w: number, h: number, color: string, inset = 0.3) => {
    wallBox(side, along, y, inset, w, h, 0.06, '#05050A');
    wallBox(side, along, y + h / 2 - 0.03, inset + 0.04, w, 0.06, 0.03, color, { unlit: true });
    wallBox(side, along, y - h / 2 + 0.03, inset + 0.04, w, 0.06, 0.03, color, { unlit: true });
    for (const d of [-1, 1]) wallBox(side, along + d * (w / 2 - 0.03), y, inset + 0.04, 0.06, h, 0.03, color, { unlit: true });
  };

  // ------------------------------------------------------------------------------------------------ floor: painted concrete grid, the pit line, coloured light pools
  for (let i = -4; i <= 4; i += 1) {
    box(0.05, 0.01, 2 * HZ, '#363A4E', i * 4, 0.012, 0);
    box(2 * HX, 0.01, 0.05, '#363A4E', 0, 0.012, i * 4);
  }
  box(2 * CONCERT_PIT_BARRIER.halfLength - 1, 0.01, 0.14, MAG, 0, 0.03, 9.2, { unlit: true });
  for (const [x, z, w, d, c] of [[-9, 5, 14, 10, MAG], [9, 5, 14, 10, CYA], [0, 8, 16, 6, VIO], [0, -9, 20, 8, AMB], [0, 0, 26, 8, VIO]] as const) {
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [w, d, 0.1], color: c });
  }

  // ------------------------------------------------------------------------------------------------ walls: trim, acoustic slats, sconces, banners, exit signs
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.08, 0.08, long, 0.16, 0.12, TRIM);
    wallBox(side, 0, WALL_H - 0.07, 0.07, long, 0.14, 0.14, TRIM);
  }
  for (const side of ['west', 'east'] as const) {
    for (let i = -8; i <= 8; i += 1) {
      if (i === 0) continue;
      wallBox(side, i * 2.2, 3.2, 0.12, 0.35, 6.2, 0.12, i % 2 ? '#1B1D28' : '#222633');
    }
    for (const [z, c] of [[-10, VIO], [-1, CYA], [7.7, MAG]] as const) wallBox(side, z, 4.4, 0.16, 0.09, 3.6, 0.05, c, { unlit: true });
    for (const [z, base, light] of [[-6, '#3B1C8A', '#5A33C0'], [2, '#8A1C5E', '#C03A86']] as const) {
      wallBox(side, z, 8, 0.24, 2.2, 5, 0.03, base);
      wallBox(side, z, 6.4, 0.27, 2.2, 1.8, 0.03, light, { unlit: true });
      wallBox(side, z, 9.4, 0.27, 1.4, 0.18, 0.03, '#FFFFFF', { unlit: true });
    }
    for (const a of [-14, 12]) wallBox(side, a, 3.2, 0.1, 0.7, 0.28, 0.06, '#18C964', { unlit: true });
  }

  // ------------------------------------------------------------------------------------------------ the stage
  box(CONCERT_STAGE.w, SY, CONCERT_STAGE.d, '#14151C', 0, SY / 2, SZ);
  box(CONCERT_STAGE.w - 0.04, 0.03, CONCERT_STAGE.d - 0.04, '#20222C', 0, SY + 0.016, SZ);
  box(CONCERT_STAGE.w, 0.05, 0.06, MAG, 0, SY - 0.1, SZ - CONCERT_STAGE.d / 2 - 0.03, { unlit: true });
  for (let i = 0; i < 18; i += 1) box(0.5, 0.18, 0.04, [MAG, CYA, VIO, AMB][i % 4]!, -8.0 + i * 0.94, 0.55, SZ - CONCERT_STAGE.d / 2 - 0.02, { unlit: true });
  for (const sd of [-1, 1]) {
    // a crew ramp beside the stage (it rises towards the stage)
    box(1.6, 0.08, 3.4, '#1A1C25', sd * 9.6, SY / 2, 12.6, { rx: 0.4 });
  }
  // the LED back wall: a gradient of seven bands, a sun with stripes, an equaliser of 46 bars
  wallBox('north', 0, SY + 4.0, 0.9, 15.6, 7.6, 0.3, '#0B0B10');
  const SCREEN_TOP = SY + 4.0 + 3.5;
  const BAND = 7 / 8;
  for (let i = 0; i < 8; i += 1) wallBox('north', 0, SCREEN_TOP - BAND * (i + 0.5), 1.06, 15, BAND, 0.02, ledAt((i + 0.5) / 8), { unlit: true });
  {
    const p = onWall('north', 0, 1.08);
    disc(2.2, '#FFD27A', p.x, SCREEN_TOP - 7 * 0.62, p.z, { ry: p.facing, unlit: true, group: 'north' });
    for (let i = 0; i < 9; i += 1) wallBox('north', 0, SCREEN_TOP - 7 * 0.62 - 0.35 - i * 0.262, 1.1, 4.7, 0.07 + i * 0.015, 0.02, '#1A0B4A', { unlit: true });
    for (let i = 0; i < 46; i += 1) {
      const bh = 0.44 + (((i * 97) % 110) / 110) * 1.56;
      wallBox('north', -7.3 + i * 0.318, SCREEN_TOP - 7 + bh / 2, 1.13, 0.2, bh, 0.02, i % 2 ? MAG : CYA, { unlit: true });
    }
  }
  // the two side screens, turned a little towards the middle of the hall
  for (const sd of [-1, 1]) {
    const f = frame(sd * 11.2, 0, 15.6, Math.PI + sd * 0.28);
    f.box(0.3, 6.2, 3.4, '#0B0B10', 0, 5.4, 0);
    for (let i = 0; i < 5; i += 1) f.box(0.02, 1.18, 3.2, ledAt((i + 0.5) / 5), 0.16, 2.45 + 1.18 * (4 - i) + 0.59, 0, { unlit: true });
    for (let i = 0; i < 9; i += 1) {
      const bh = 0.4 + ((i * 37) % 9) * 0.11;
      f.box(0.02, bh, 0.22, i % 2 ? MAG : CYA, 0.19, 2.5 + bh / 2, -1.4 + i * 0.35, { unlit: true });
    }
  }
  // stage props: drum riser and kit, DJ table, amps, monitors, singer and guitarist
  box(3.2, 0.3, 2.6, '#1A1C25', 4.6, SY + 0.15, 16.6);
  {
    const d = frame(4.6, SY + 0.3, 16.6, Math.PI);
    d.cyl(0.32, 0.32, 0.36, '#7A1F1F', 0, 0.38, 0.1, { rx: Math.PI / 2 });
    for (const [x, y, z, r] of [[-0.5, 0.78, 0.3, 0.2], [0, 0.8, 0.45, 0.2], [0.5, 0.74, 0.3, 0.22]] as const) d.cyl(r, r, 0.16, '#E8E8EC', x, y, z);
    d.cyl(0.24, 0.24, 0.1, '#E8E8EC', -0.7, 0.62, -0.2);
    d.cyl(0.2, 0.2, 0.2, '#7A1F1F', 0.8, 0.45, -0.1);
    for (const [x, y, z] of [[-1.0, 1.15, 0.3], [0.9, 1.2, 0.2], [0.2, 1.3, 0.8]] as const) {
      d.cyl(0.28, 0.28, 0.012, '#D8B24A', x, y, z);
      d.cyl(0.01, 0.01, y - 0.2, '#999999', x, (y - 0.2) / 2 + 0.2 - 0.2, z);
    }
    d.cyl(0.18, 0.18, 0.05, '#222222', 0, 0.5, -0.65);
    d.cyl(0.02, 0.02, 0.4, '#999999', 0, 0.25, -0.65);
    s.person(4.6, 16.9, Math.PI, { sit: true, body: '#C9566F', y: SY + 0.18, hair: '#2A1A12', arms: true });
  }
  box(3.2, 1.0, 0.8, '#0F1016', 0, SY + 0.5, 14.6);
  box(3.0, 0.05, 0.9, '#2A2D3A', 0, SY + 1.02, 14.6);
  for (const x of [-0.9, 0.9]) {
    box(0.5, 0.06, 0.5, '#1C1D24', x, SY + 1.08, 14.55);
    cyl(0.2, 0.2, 0.02, '#22D3EE', x, SY + 1.12, 14.55, { unlit: true });
  }
  box(0.5, 0.08, 0.5, '#15161C', 0, SY + 1.09, 14.55);
  for (let i = 0; i < 6; i += 1) box(0.05, 0.02, 0.2, [MAG, CYA, LIM][i % 3]!, -0.16 + i * 0.065, SY + 1.15, 14.5, { unlit: true });
  box(0.56, 0.02, 0.4, '#D0D3DA', 1.35, SY + 1.13, 14.55);
  for (let i = 0; i < 14; i += 1) box(0.2, 0.7, 0.04, [MAG, CYA, VIO, AMB][i % 4]!, -1.4 + i * 0.215, SY + 0.5, 14.18, { unlit: true });
  s.person(0, 14.9, Math.PI, { body: '#1B1B22', legs: '#1B1B22', y: SY, hair: '#EAEAEA' });
  s.person(-3.4, 13.6, Math.PI, { body: '#E04A8F', legs: '#1B1B22', y: SY, hair: '#1A1A1A' });
  cyl(0.012, 0.012, 1.5, '#333333', -3.4, SY + 0.75, 13.15);
  sph(0.04, '#222222', -3.4, SY + 1.52, 13.15);
  s.person(-6.0, 14.8, Math.PI, { body: '#2D9F7B', legs: '#1B1B22', y: SY, hair: '#6B4128' });
  box(0.1, 0.9, 0.32, '#B5532B', -5.85, SY + 1.05, 14.6, { rz: 0.5 });
  for (const [x, z] of [[-3.4, 12.4], [3.4, 12.4], [0, 12.4], [-6.4, 12.8]] as const) box(0.7, 0.34, 0.5, '#15161B', x, SY + 0.2, z, { rx: -0.5 });
  for (const x of [-7.4, 7.4]) {
    box(0.9, 1.3, 0.5, '#15161B', x, SY + 0.65, 18.3);
    cyl(0.26, 0.26, 0.02, '#333333', x, SY + 0.95, 18.04, { rx: Math.PI / 2 });
  }

  // ------------------------------------------------------------------------------------------------ the rig: trusses, light cans, beams, lasers, line arrays, ground stacks
  const TY = 11.2;
  s.truss(-9.2, 12.4, 9.2, 12.4, TY);
  s.truss(-9.2, 18.4, 9.2, 18.4, TY + 0.8);
  s.truss(-9.2, 12.4, -9.2, 18.4, TY + 0.4);
  s.truss(9.2, 12.4, 9.2, 18.4, TY + 0.4);
  s.truss(-9.2, 2.0, 9.2, 2.0, 12.4);
  s.truss(-9.2, -6.0, 9.2, -6.0, 12.6);
  for (const x of [-9.2, 9.2]) for (const z of [12.4, 18.4]) box(0.45, TY + 0.4, 0.45, '#9EA3AF', x, (TY + 0.4) / 2, z);
  const FIX = [[-8, MAG], [-6, CYA], [-4, AMB], [-2, VIO], [0, MAG], [2, CYA], [4, AMB], [6, VIO], [8, MAG]] as const;
  FIX.forEach(([x, c], i) => {
    s.par(x, TY - 0.25, 12.4, c);
    s.beam(x, TY - 0.8, 12.4, x * 1.9 + (i % 2 ? 2 : -2), 0.2, 0.5 - (i % 3) * 3.0, c, 1.6 + (i % 3) * 0.4, 0.2);
  });
  FIX.forEach(([x, c], i) => {
    s.par(x * 0.9 + 0.6, TY + 0.55, 18.4, c);
    s.beam(x * 0.9 + 0.6, TY, 18.2, x * -0.7, 0.4, 3.0 - (i % 4) * 2.5, [CYA, MAG, VIO, AMB, LIM][i % 5]!, 1.4, 0.16);
  });
  for (const x of [-8.4, -4.2, 4.2, 8.4]) {
    s.par(x, 12.2, 2.0, AMB);
    s.beam(x, 11.7, 2.0, x * 0.4, 0, 7.5, '#FFE2A0', 1.8, 0.14);
  }
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 8; i += 1) s.speaker(sd * 11.6, 13.0 - i * 0.55, 12.4, Math.PI + sd * (0.2 - i * 0.035), 0.95, 0.52, 0.7, '#15161B', 'ceiling');
    cyl(0.012, 0.012, 1.4, '#555555', sd * 11.1, 13.6, 12.4, { group: 'ceiling' });
    for (const x of [5.8, 7.5]) {
      box(1.6, 1.1, 1.1, '#12131A', sd * x, 0.55, 10.9);
      cyl(0.45, 0.45, 0.04, '#2C2D35', sd * x, 0.55, 10.33, { rx: Math.PI / 2 });
    }
  }
  for (let i = 0; i < 9; i += 1) s.laser(-0.4 + i * 0.1, TY - 0.2, 12.5, -13 + i * 3.2, 4.0, -6 + (i % 2) * 3, i % 2 ? LIM : CYA);
  // roof
  box(2 * HX, 0.3, 2 * HZ, '#0C0C12', 0, WALL_H + 0.15, 0, { group: 'ceiling' });
  for (let i = -4; i <= 4; i += 1) box(0.4, 0.5, 2 * HZ, '#14151C', i * 4.4, WALL_H - 0.2, 0, { group: 'ceiling' });

  // ------------------------------------------------------------------------------------------------ the photo pit: barrier panels and security
  for (let i = 0; i < 9; i += 1) {
    const x = -8 + i * 2;
    const z = CONCERT_PIT_BARRIER.z;
    box(1.9, 0.05, 0.06, '#C8CCD4', x, 1.05, z);
    box(1.9, 0.05, 0.06, '#C8CCD4', x, 0.62, z);
    for (const dx of [-0.95, 0.95]) box(0.05, 1.1, 0.06, '#C8CCD4', x + dx, 0.55, z);
    box(0.06, 0.06, 0.5, '#C8CCD4', x - 0.95, 0.03, z + 0.2);
  }
  for (const x of [-6.2, -1.4, 3.6, 7.0]) s.person(x, 9.5, Math.PI, { body: '#E8E23A', legs: '#1B1B22', hair: '#1A1A1A' });
  s.person(-8.4, 9.5, 0, { body: '#E8E23A', legs: '#1B1B22' });

  // ------------------------------------------------------------------------------------------------ the crowd
  const FRONT: ReadonlyArray<readonly [number, number, number]> = [[-2.6, 5.4, 3], [3.4, 3.6, 8]];
  for (let i = 0; i < 74; i += 1) {
    const row = Math.floor(i / 11);
    const x = -8.6 + (i % 11) * 1.72 + (rnd() - 0.5) * 0.9;
    const z = 8.4 - row * 1.6 - rnd() * 0.5;
    if (FRONT.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < 0.9)) continue; // a figure of the crowd would stand inside one of the two in front
    const glow = i % 4 === 0 ? [MAG, CYA, LIM, AMB][i % 3]! : null;
    s.fan(x, z, Math.PI + (rnd() - 0.5) * 0.4, i, { up: i % 5 !== 0, glow });
  }
  for (const [x, z, i] of FRONT) s.fan(x, z, Math.PI, i, { up: true, glow: MAG });
  for (const [x, z, i] of [[-3.2, -9.0, 0], [4.2, -12.0, 5], [-5.4, -3.0, 2]] as const) s.fan(x, z, i % 2 ? 0.8 : -0.6, i + 40, { up: false });

  // ------------------------------------------------------------------------------------------------ the mixing tower (front of house)
  {
    const { x, z, w, d } = CONCERT_FOH;
    box(w, 0.5, d, '#14151C', x, 0.25, z);
    box(w, 0.1, d, '#22242E', x, 0.55, z);
    box(3.0, 0.9, 1.0, '#0F1016', x, 1.05, z - 0.4);
    box(3.0, 0.04, 1.1, '#2A2D3A', x, 1.53, z - 0.35);
    for (let i = 0; i < 16; i += 1) box(0.06, 0.02, 0.5, [MAG, CYA, LIM, AMB][i % 4]!, -1.3 + i * 0.17, 1.57, z - 0.3, { unlit: true });
    s.person(0, z + 0.5, 0, { body: '#2D3040', hair: '#1A1A1A' });
    for (const px of [-3.4, 3.4]) {
      cyl(0.04, 0.04, 2.6, '#555555', px, 1.3, -3.0);
      s.speaker(px, 2.6, -3.0, Math.PI, 0.7, 0.9, 0.6);
    }
    for (const rx of [-2.2, 2.2]) box(0.05, 0.9, d, '#C8CCD4', rx + Math.sign(rx) * 0.1, 0.95, z);
    box(w + 0.2, 0.9, 0.05, '#C8CCD4', x, 0.95, z - d / 2 - 0.1);
  }

  // ------------------------------------------------------------------------------------------------ the bar (west wall)
  {
    const bx = CONCERT_BAR.x;
    const bz = CONCERT_BAR.z;
    box(1.4, 1.1, CONCERT_BAR.d, '#1C1E28', bx, 0.55, bz);
    box(1.7, 0.06, CONCERT_BAR.d + 0.2, '#2C2F3C', bx, 1.13, bz);
    box(0.03, 0.7, CONCERT_BAR.d - 0.2, CYA, bx + 0.72, 0.55, bz, { unlit: true });
    box(0.03, 0.04, CONCERT_BAR.d, MAG, bx + 0.78, 1.08, bz, { unlit: true });
    box(0.4, 3.6, CONCERT_BAR.d, '#0C0D12', -19.6, 1.8, bz, { group: 'west' });
    const BOTTLE = ['#2D9F7B', '#E8B84A', '#B3262E', '#3E6FB0', '#C9A24A', '#E8E8EC'];
    [1.3, 1.9, 2.5, 3.1].forEach((y, row) => {
      box(0.45, 0.04, CONCERT_BAR.d - 0.2, '#2A2D3A', -19.4, y, bz, { group: 'west' });
      box(0.04, 0.05, CONCERT_BAR.d - 0.2, row % 2 ? MAG : VIO, -19.17, y - 0.08, bz, { unlit: true, group: 'west' });
      for (let i = 0; i < 12; i += 1) s.bottle(-19.4, y + 0.02, bz - 3.85 + i * 0.7, BOTTLE[(i + row * 2) % 6]!);
    });
    neonBoard('west', bz, 4.6, 3.0, 1.1, MAG);
    for (let i = 0; i < 7; i += 1) {
      const z = -17.2 + i * 1.15;
      cyl(0.2, 0.2, 0.07, i % 2 ? '#B3262E' : '#1F2230', -16.7, 0.74, z);
      cyl(0.03, 0.03, 0.7, '#999999', -16.7, 0.37, z);
      k.torus(0.17, 0.012, '#999999', -16.7, 0.28, z, { rx: Math.PI / 2 });
    }
    s.person(-18.9, -12.4, -Math.PI / 2, { body: '#1B1B22', legs: '#1B1B22', hair: '#C9A15A' });
    s.person(-18.9, -15.9, -Math.PI / 2, { body: '#1B1B22', legs: '#1B1B22', hair: '#2A1A12' });
    for (const z of [-16.0, -14.4, -12.2]) s.person(-16.5, z, -Math.PI / 2, { sit: true, body: '#C9566F', y: 0.1 });
    for (let i = 0; i < 5; i += 1) cyl(0.04, 0.04, 0.1, '#DDEBEE', bx + 0.3, 1.21, -17 + i * 1.4);
    pad(3.4, CONCERT_BAR.d + 1.6, bx + 0.4, bz, 0.26);
  }

  // ------------------------------------------------------------------------------------------------ the merch stand (east wall)
  {
    const mx = CONCERT_MERCH.x;
    const mz = CONCERT_MERCH.z;
    box(1.4, 1.05, CONCERT_MERCH.d, '#1C1E28', mx, 0.525, mz);
    box(1.7, 0.06, CONCERT_MERCH.d + 0.2, '#E8E8EC', mx, 1.08, mz);
    box(0.03, 0.04, CONCERT_MERCH.d, AMB, mx - 0.78, 1.0, mz, { unlit: true });
    // the clothes rail on the wall: a pipe frame with nine shirts
    const rx = 19.5;
    box(0.04, 0.05, 4.8, '#C8CCD4', rx, 2.4, mz, { group: 'east' });
    for (const dz of [-2.4, 2.4]) box(0.04, 2.4, 0.05, '#C8CCD4', rx, 1.2, mz + dz, { group: 'east' });
    for (let i = 0; i < 9; i += 1) {
      box(0.02, 0.5, 0.36, ['#1A1A22', '#E04A8F', '#E8E8EC', '#3E6FB0', '#222222'][i % 5]!, rx - 0.04, 2.1, mz - 2.0 + i * 0.5, { group: 'east' });
      box(0.02, 0.02, 0.5, '#C8CCD4', rx - 0.04, 2.38, mz - 2.0 + i * 0.5, { group: 'east' });
    }
    for (let i = 0; i < 4; i += 1) wallBox('east', -16.6 + i * 0.9, 2.9, 0.22, 0.5, 0.7, 0.03, [MAG, CYA, VIO, AMB][i]!, { unlit: true });
    neonBoard('east', mz, 4.3, 3.4, 0.9, AMB);
    for (let i = 0; i < 6; i += 1) box(0.34, 0.06, 0.28, ['#1A1A22', '#E04A8F', '#E8E8EC'][i % 3]!, mx - 0.2, 1.14 + (i % 3) * 0.04, -16.4 + i * 0.5);
    s.person(18.9, -12.4, Math.PI / 2, { body: '#E04A8F', legs: '#1B1B22', hair: '#6B4128' });
    s.person(16.0, -13.2, -Math.PI / 2, { body: '#3E6FB0', hair: '#1A1A1A' });
    pad(3.4, CONCERT_MERCH.d + 1.6, mx - 0.4, mz, 0.26);
  }

  // ------------------------------------------------------------------------------------------------ the VIP wings: podium, sofas, tables, ropes, neon, lamps
  for (const sd of [-1, 1]) {
    const cx = sd * 7.5;
    box(11, 0.35, 5.8, '#1A1B24', cx, 0.175, -17);
    box(11, 0.03, 0.06, GOLD, cx, 0.365, -14.13, { unlit: true });
  }
  CONCERT_VIP_X.forEach((x, i) => {
    const y0 = groundHeight({ raised }, x, CONCERT_VIP_Z);
    const f = frame(x, y0, CONCERT_VIP_Z, 0);
    f.box(2.4, 0.34, 0.95, '#6B1D3A', 0, 0.17, 0);
    f.box(2.4, 0.62, 0.22, '#5A1730', 0, 0.65, -0.4);
    for (const sx of [-1, 1]) f.box(0.2, 0.7, 1.0, '#5A1730', sx * 1.2, 0.35, 0);
    for (const sx of [-0.6, 0.6]) f.box(0.9, 0.16, 0.7, '#7B2548', sx, 0.42, 0.05);
    f.box(0.3, 0.3, 0.1, GOLD, -0.7, 0.8, -0.1, { ry: 0.3 });
    f.box(1.4, 0.07, 0.7, '#0F1016', 0, 0.45, 1.35);
    for (const dx of [-0.6, 0.6]) f.box(0.06, 0.4, 0.06, GOLD, dx, 0.22, 1.35);
    f.cyl(0.12, 0.1, 0.28, '#C8CCD4', 0.3, 0.62, 1.35);
    f.cyl(0.035, 0.04, 0.2, '#2D9F7B', 0.3, 0.86, 1.35, { unlit: true });
    for (const dx of [-0.35, -0.1]) f.cyl(0.04, 0.03, 0.12, '#DDEBEE', dx, 0.54, 1.35);
    // a guest on the right cushion (the left one is the seat of the layout)
    if (i % 2 === 0) s.person(x + 0.6, CONCERT_VIP_Z, 0, { sit: true, body: ['#C9566F', '#7B5AA6', '#E8B84A'][i % 3]!, hair: '#2A1A12', y: y0 });
    box(2.0, 0.03, 0.03, [VIO, MAG, CYA][i % 3]!, x, 4.3, -19.85, { unlit: true, group: 'south' });
    k.blob(0.9, x, CONCERT_VIP_Z, 0.2, { y: y0 + FLOOR_Y, stretch: 2.4 });
  });
  for (const [x1, x2] of [[-12.2, -5.0], [-5.0, -2.4], [2.4, 5.0], [5.0, 12.2]] as const) s.stanchion(x1, -14.0, x2, -14.0);
  neonBoard('south', -7.5, 6.0, 3.0, 1.1, '#FFC857', 0.4);
  neonBoard('south', 7.5, 6.0, 3.0, 1.1, '#FFC857', 0.4);
  for (const x of [-9, -5.4, 5.4, 9]) {
    cyl(0.02, 0.02, 2.2, '#222222', x, 0.35 + 1.1, -19.4);
    sph(0.18, '#FFE2A0', x, 0.35 + 2.3, -19.4, { unlit: true });
  }
  // the gate: arch, screen, turnstiles, scanners, two guards
  {
    const g = CONCERT_GATE;
    box(5.4, 0.5, 0.5, '#101119', 0, 4.6, g.z);
    for (const sx of [-1, 1]) box(0.5, 4.6, 0.5, '#101119', sx * g.pillarX, 2.3, g.z);
    box(4.6, 3.8, 0.12, '#2F4E86', 0, 2.0, -19.85, { unlit: true });
    neonBoard('south', 0, 4.6, 4.2, 0.9, CYA, 0.66);
    for (const sx of [-1, 1]) {
      box(0.2, 1.1, 0.9, '#2C2F3C', sx * g.turnstileX, 0.55, g.turnstileZ);
      box(0.12, 0.14, 0.1, LIM, sx * g.turnstileX, 1.18, g.turnstileZ, { unlit: true });
    }
    box(1.0, 0.05, 0.05, '#C8CCD4', -0.7, 0.95, g.turnstileZ);
    s.person(2.0, -17.4, Math.PI, { body: '#1B1B22', legs: '#1B1B22', hair: '#1A1A1A' });
    s.person(-2.0, -17.4, Math.PI, { body: '#1B1B22', legs: '#1B1B22', hair: '#6B4128' });
    add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: -17, size: [6, 4, 0.14], color: '#4A78C8' });
  }

  // ------------------------------------------------------------------------------------------------ chairs: a seat board and a painted shadow under every seat, painted shade
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised }, seat.x, seat.z);
    box(0.5, 0.05, 0.5, '#7B2548', seat.x, gy + 0.42, seat.z);
    blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }
  pad(CONCERT_STAGE.w + 2, 3, 0, 11.4, 0.3);
  pad(5.2, 4.2, 0, -4.2, 0.3);

  const signs: DecorSign[] = [
    { id: 'concert-led', x: 0, y: SY + 6.6, z: HZ - 1.3, within: 60, group: 'north' },
    { id: 'concert-bar', x: -19.3, y: 4.6, z: CONCERT_BAR.z, within: 40, group: 'west' },
    { id: 'concert-merch', x: 19.3, y: 4.3, z: CONCERT_MERCH.z, within: 40, group: 'east' },
    { id: 'concert-gate', x: 0, y: 4.6, z: -19.0, within: 45, group: 'south' },
    { id: 'concert-vip', x: -7.5, y: 6.0, z: -19.2, within: 45, group: 'south' },
    { id: 'concert-vip-east', x: 7.5, y: 6.0, z: -19.2, within: 45, group: 'south' },
  ];

  return {
    venueId: 'concert-arena',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised,
    seatHeight: 0.5,
    signs,
    palette: { floor: '#2A2D3C', wall: '#33374D', fog: '#07070C' },
    fog: { near: 70, far: 140 },
    light: { sky: '#A8AAF0', ground: '#40405C', skyIntensity: 1.8, sun: '#C8CCFF', sunIntensity: 0.9 },
  };
}
