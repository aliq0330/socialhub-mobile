import {
  ARCADE_BLOCKS,
  ARCADE_COUNTER,
  ARCADE_DANCE,
  ARCADE_PLATFORMS,
  ARCADE_SOFA_X,
  ARCADE_SOFA_Z,
  ARCADE_TABLE_Z,
} from '../../../engine/layouts/arcade.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y, type Side } from './kit.ts';
import { createStageKit, NEON } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The game arcade, dressed: a 24 m by 20 m neon hall with four back-to-back blocks of upright cabinets (eight games, glowing marquees and screens),
 * a tournament ring in the middle with two versus screens, a trophy stand and a hanging four-sided scoreboard, five claw machines along the west wall,
 * a dance machine on a low platform and three arcade hoops along the east wall, a prize counter with four shelves of prizes and two lounge sofas at the north wall,
 * the entrance with its token machines, and two air hockey tables. Light is painted (unlit panels, strips, beams of colour on the floor): no shadow maps, no point lights.
 * Engine coordinates; the prize counter is at +z, the entrance at -z. The sofa seats are generated from the layout.
 */

const HX = 12;
const HZ = 10;
const WALL_H = 4.8;
const { mag: MAG, cya: CYA, amb: AMB, vio: VIO, lim: LIM, blu: BLU } = NEON;
const RED = '#FF4D4D';
const PAL = [MAG, CYA, AMB, VIO, LIM, RED, BLU];
const TRIM = '#120D26';

/** Per game: sky, ground, accent of the little painted screen, then the marquee and the two strip colours. */
const GAMES: ReadonlyArray<{ sky: string; ground: string; accent: string; marquee: string; strip: string; strip2: string }> = [
  { sky: '#0B1740', ground: '#3A3F4D', accent: '#FF3030', marquee: '#FF7A1A', strip: CYA, strip2: MAG }, // race
  { sky: '#2A0B3D', ground: '#D1481B', accent: '#FFD23A', marquee: '#D11B1B', strip: AMB, strip2: RED }, // fight
  { sky: '#08241A', ground: '#17A06A', accent: '#FF3030', marquee: '#17A06A', strip: LIM, strip2: CYA }, // shoot
  { sky: '#0F1030', ground: '#6A3AD1', accent: '#22D3EE', marquee: '#6A3AD1', strip: VIO, strip2: CYA }, // puzzle
  { sky: '#030312', ground: '#0A0A55', accent: '#FFD23A', marquee: '#FFD23A', strip: AMB, strip2: BLU }, // pac
  { sky: '#02030F', ground: '#1B2A7A', accent: '#7CFF4D', marquee: '#22D3EE', strip: CYA, strip2: LIM }, // space
  { sky: '#0A3A1B', ground: '#7AD11B', accent: '#FFD23A', marquee: '#7AD11B', strip: LIM, strip2: AMB }, // kart
  { sky: '#2D0B3D', ground: '#D11B8A', accent: '#FFFFFF', marquee: '#D11B8A', strip: MAG, strip2: VIO }, // dance
];
const BODY = ['#1B1F3A', '#2A1B3A', '#1B2E3A', '#3A1B2A', '#1B3A2E', '#2E2E3A'];

export function buildArcadeDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 61);
  const { add, box, cyl, sph, torus, blob, pad, wallBox, frame, rnd } = k;
  const s = createStageKit(k);
  const raised = [...ARCADE_PLATFORMS];

  /** A dark board on a wall with a glowing frame: the translated sign text is drawn over it. */
  const neonBoard = (side: Side, along: number, y: number, w: number, h: number, color: string, inset = 0.3) => {
    wallBox(side, along, y, inset, w, h, 0.06, '#05050A');
    wallBox(side, along, y + h / 2 - 0.03, inset + 0.04, w, 0.06, 0.03, color, { unlit: true });
    wallBox(side, along, y - h / 2 + 0.03, inset + 0.04, w, 0.06, 0.03, color, { unlit: true });
    for (const d of [-1, 1]) wallBox(side, along + d * (w / 2 - 0.03), y, inset + 0.04, 0.06, h, 0.03, color, { unlit: true });
  };

  // ------------------------------------------------------------------------------------------------ floor: neon confetti (one piece per cell), lit aisles, the entrance mat
  for (let ix = 0; ix < 15; ix += 1) for (let iz = 0; iz < 16; iz += 1) {
    const i = ix * 16 + iz;
    const x = -11.2 + ix * 1.6 + 0.8 + (rnd() - 0.5) * 0.9;
    const z = -9.6 + iz * 1.2 + 0.6 + (rnd() - 0.5) * 0.5;
    const vertical = i % 3 === 1;
    box(vertical ? 0.12 : i % 3 === 0 ? 0.5 : 0.3, 0.01, vertical ? 0.5 : i % 3 === 0 ? 0.12 : 0.3, PAL[i % PAL.length]!, x, 0.006, z, { unlit: true });
  }
  for (const z of [1.0, -5.0, 7.0]) box(2 * HX - 1, 0.012, 0.1, CYA, 0, 0.016, z, { unlit: true });
  for (const x of [-9.3, 0, 9.3]) box(0.1, 0.012, 14, MAG, x, 0.017, 1, { unlit: true });
  box(3.2, 0.02, 1.6, '#2A2447', 0, 0.012, -9.0);
  box(3.0, 0.02, 0.06, AMB, 0, 0.026, -8.3, { unlit: true });
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 0, size: [9, 9, 0.2], color: MAG });
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: -9, size: [8, 3, 0.16], color: AMB });
  add({ shape: 'glow', x: -6, y: FLOOR_Y + 0.004, z: 1, size: [8, 3, 0.1], color: CYA });
  add({ shape: 'glow', x: 6, y: FLOOR_Y + 0.004, z: 1, size: [8, 3, 0.1], color: MAG });

  // ------------------------------------------------------------------------------------------------ walls: trim, LED strips, padded panels
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.08, 0.08, long, 0.16, 0.12, TRIM);
    wallBox(side, 0, WALL_H - 0.07, 0.07, long, 0.14, 0.14, TRIM);
    const c = side === 'west' ? VIO : side === 'east' ? CYA : side === 'north' ? MAG : AMB;
    wallBox(side, 0, 0.55, 0.07, long - 0.4, 0.06, 0.05, c, { unlit: true });
    wallBox(side, 0, 3.7, 0.07, long - 0.4, 0.05, 0.05, '#9AA8FF', { unlit: true });
  }
  for (const side of ['west', 'east'] as const) {
    for (let i = -4; i <= 4; i += 1) wallBox(side, i * 2.1, 2.2, 0.1, 1.9, 2.5, 0.06, i % 2 ? '#352869' : '#2A205A');
  }

  // ------------------------------------------------------------------------------------------------ the cabinet blocks
  /** An upright cabinet standing at (x, z) with its screen towards the heading `rot`. */
  const cabinet = (x: number, z: number, rot: number, game: number, body: string) => {
    const g = GAMES[game % GAMES.length]!;
    const f = frame(x, 0, z, rot);
    f.box(0.74, 1.68, 0.54, body, 0, 0.84, 0);
    f.box(0.7, 0.06, 0.66, '#0E0E14', 0, 0.9, 0.07); // control deck
    f.cyl(0.012, 0.012, 0.09, '#222222', -0.17, 0.975, 0.3);
    f.sph(0.03, game % 2 ? RED : BLU, -0.17, 1.03, 0.3, { unlit: true });
    for (let i = 0; i < 3; i += 1) f.cyl(0.022, 0.022, 0.015, PAL[(i + game + 2) % 7]!, 0.0 + i * 0.07, 0.9375 + 0.0, 0.3, { unlit: true });
    f.box(0.62, 0.5, 0.04, '#07070C', 0, 1.3, 0.29); // bezel
    f.box(0.56, 0.22, 0.01, g.sky, 0, 1.41, 0.315, { unlit: true }); // the painted screen: sky, ground and one bright piece
    f.box(0.56, 0.22, 0.01, g.ground, 0, 1.19, 0.315, { unlit: true });
    f.box(0.2, 0.08, 0.01, g.accent, 0.1, 1.2, 0.33, { unlit: true });
    f.box(0.7, 0.2, 0.34, g.marquee, 0, 1.78, 0.1, { unlit: true }); // the lit marquee
    f.box(0.04, 1.4, 0.04, g.strip, -0.36, 0.9, 0.29, { unlit: true }); // edge strips
    f.box(0.66, 0.04, 0.04, g.strip2, 0.04, 0.62, 0.29, { unlit: true });
  };
  ARCADE_BLOCKS.forEach(([bx, bz], bi) => {
    for (let i = 0; i < 8; i += 1) {
      const x = bx - 2.625 + i * 0.75;
      cabinet(x, bz - 0.33, Math.PI, i + (bx > 0 ? 3 : 0) + (bz > 0 ? 1 : 0), BODY[(i * 5 + 1) % 6]!);
      cabinet(x, bz + 0.33, 0, i + 2 + (bx > 0 ? 1 : 0) + (bz > 0 ? 3 : 0), BODY[(i * 3 + 2) % 6]!);
    }
    // the block's overhead name board and two neon bars, hung from the ceiling
    box(2.0, 0.5, 0.1, '#05050A', bx, 2.6, bz, { group: 'ceiling' });
    box(2.0, 0.05, 0.12, [CYA, RED, LIM, VIO][bi]!, bx, 2.325, bz, { unlit: true, group: 'ceiling' });
    box(2.0, 0.05, 0.12, [CYA, RED, LIM, VIO][bi]!, bx, 2.875, bz, { unlit: true, group: 'ceiling' });
    box(6.0, 0.05, 0.05, MAG, bx, 2.05, bz - 0.2, { unlit: true, group: 'ceiling' });
    box(6.0, 0.05, 0.05, CYA, bx, 2.12, bz + 0.2, { unlit: true, group: 'ceiling' });
    for (const dx of [-0.9, 0.9]) cyl(0.012, 0.012, WALL_H - 2.88, '#444444', bx + dx, (WALL_H + 2.88) / 2, bz, { group: 'ceiling' });
    pad(6.6, 1.9, bx, bz, 0.34);
  });

  // ------------------------------------------------------------------------------------------------ west wall: five claw machines
  for (const z of [-7.5, -5.4, -3.3, -1.2, 0.9]) {
    const f = frame(-HX + 0.9, 0, z, Math.PI / 2);
    f.box(1.0, 0.8, 0.9, '#D11B8A', 0, 0.4, 0);
    f.box(1.0, 0.04, 0.9, '#2A1038', 0, 0.9, 0); // the floor of the glass case
    for (const [lx, ff] of [[-0.46, 0.41], [0.46, 0.41], [-0.46, -0.41], [0.46, -0.41]] as const) f.box(0.04, 1.1, 0.04, '#E8E8F0', lx, 1.47, ff);
    f.box(1.0, 0.18, 0.9, MAG, 0, 2.05, 0, { unlit: true });
    for (let i = 0; i < 9; i += 1) f.sph(0.12, PAL[(i * 2) % 7]!, -0.3 + (i % 3) * 0.3, 1.04 + Math.floor(i / 3) * 0.22, 0.1 - ((i * 7) % 3) * 0.14);
    f.cyl(0.01, 0.01, 0.4, '#999999', 0.1, 1.7, 0);
    f.box(0.12, 0.05, 0.12, '#999999', 0.1, 1.5, 0);
    f.cyl(0.03, 0.03, 0.04, '#FFD23A', 0.3, 0.8, 0.46, { unlit: true });
    f.sph(0.035, RED, -0.3, 0.82, 0.46, { unlit: true });
  }
  pad(1.8, 10.4, -11.1, -3.3, 0.3);
  neonBoard('west', -3.3, 3.4, 2.3, 0.6, MAG, 0.3);

  // ------------------------------------------------------------------------------------------------ east wall: dance machine, three arcade hoops, air hockey
  {
    const f = frame(HX - 1.6, 0, 6.8, -Math.PI / 2);
    const top = ARCADE_DANCE.height;
    f.box(2.0, top, 2.2, '#16102E', 0, top / 2, 1.0); // the platform (walkable: see ARCADE_PLATFORMS)
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) {
      if ((r + c) % 2 !== 0 && !(r === 1 && c === 1)) continue;
      f.box(0.58, 0.012, 0.58, [MAG, CYA, LIM, AMB, VIO][(r * 3 + c) % 5]!, -0.66 + c * 0.66, top + 0.006 + 0.0, 0.5 + r * 0.66, { unlit: true });
    }
    f.box(2.2, 2.8, 0.3, '#10101C', 0, 1.4, -0.15);
    f.box(1.9, 0.7, 0.01, '#2D0B3D', 0, 1.65, 0.01, { unlit: true });
    f.box(1.9, 0.7, 0.01, '#D11B8A', 0, 2.35, 0.01, { unlit: true });
    for (let i = 0; i < 4; i += 1) f.box(0.34, 0.34, 0.01, [MAG, CYA, LIM, AMB][i]!, -0.78 + i * 0.52, 1.8 + (i % 2) * 0.4, 0.025, { unlit: true });
    f.box(2.2, 0.08, 0.3, MAG, 0, 2.84, -0.15, { unlit: true });
    for (const sd of [-1, 1]) f.box(0.05, 1.0, 0.05, '#C9CCD6', sd * 1.0, top + 0.5, 1.9);
    pad(3.6, 3.4, 9.6, 6.8, 0.26);
  }
  for (const z of [-1.2, 1.2, 3.6]) {
    const f = frame(HX - 1.15, 0, z, -Math.PI / 2);
    f.box(1.0, 0.7, 2.0, '#1B3A8A', 0, 0.35, 0);
    f.box(1.0, 0.08, 1.9, '#E0742A', 0, 0.74, 0);
    f.box(0.9, 2.2, 0.06, '#101030', 0, 1.8, -0.95);
    f.box(0.62, 0.42, 0.04, '#FFFFFF', 0, 2.1, -0.9);
    torus(0.17, 0.012, '#FF5A1F', f.at(0, 0.76 * -1).x, 1.88, f.at(0, -0.76).z, { rx: Math.PI / 2 });
    for (let i = 0; i < 5; i += 1) f.sph(0.1, '#E0742A', -0.3 + i * 0.15, 0.88, 0.4);
    f.box(1.0, 0.05, 0.05, AMB, 0, 2.95, -0.95, { unlit: true });
  }
  neonBoard('east', 3.0, 3.6, 3.2, 0.55, LIM, 0.3);
  const airHockey = (x: number, z: number, rot: number, body: string, surface: string, line: string) => {
    const f = frame(x, 0, z, rot);
    f.box(1.2, 0.8, 2.3, body, 0, 0.4, 0);
    f.box(1.0, 0.04, 2.1, surface, 0, 0.82, 0);
    f.box(0.04, 0.05, 2.1, line, 0, 0.86, 0, { unlit: true });
    f.cyl(0.1, 0.1, 0.04, RED, -0.2, 0.86, 0.6);
    f.cyl(0.1, 0.1, 0.04, CYA, 0.2, 0.86, -0.6);
    pad(1.9, 3.0, x, z, 0.26);
  };
  airHockey(HX - 1.5, -8, -Math.PI / 2, '#0F2A52', '#E8F3FF', CYA);
  airHockey(-8.6, -6.6, 0, '#4A1B52', '#F0E8FF', MAG);
  airHockey(8.6, -6.6, 0, '#4A1B52', '#F0E8FF', MAG);

  // ------------------------------------------------------------------------------------------------ the tournament ring (flat, centre of the hall)
  {
    cyl(2.6, 2.6, 0.034, '#12102A', 0, 0.017, 0);
    torus(2.62, 0.045, MAG, 0, 0.06, 0, { rx: Math.PI / 2, unlit: true });
    torus(1.8, 0.03, CYA, 0, 0.055, 0, { rx: Math.PI / 2, unlit: true });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      box(0.5, 0.012, 0.5, PAL[i % 7]!, Math.cos(a) * 2.2, 0.04, Math.sin(a) * 2.2, { unlit: true });
    }
    // the two versus screens, facing each other across the ring
    [-1, 1].forEach((sd, i) => {
      const f = frame(sd * 1.3, 0.034, 0.2, sd < 0 ? Math.PI / 2 : -Math.PI / 2);
      f.box(1.4, 0.8, 0.08, '#08080C', 0, 1.35, 0);
      f.box(1.28, 0.34, 0.01, GAMES[i === 0 ? 5 : 1]!.sky, 0, 1.52, 0.045, { unlit: true });
      f.box(1.28, 0.34, 0.01, GAMES[i === 0 ? 5 : 1]!.ground, 0, 1.18, 0.045, { unlit: true });
      f.box(0.3, 0.14, 0.01, GAMES[i === 0 ? 5 : 1]!.accent, 0.2, 1.2, 0.06, { unlit: true });
      f.box(0.08, 0.9, 0.08, '#2A2A34', 0, 0.55, -0.08);
      f.box(0.6, 0.04, 0.4, '#2A2A34', 0, 0.02, -0.12);
    });
    box(0.6, 0.8, 0.6, '#E8E4F4', 0, 0.434, 1.2);
    cyl(0.12, 0.08, 0.18, '#FFD23A', 0, 0.924, 1.2);
    cyl(0.04, 0.04, 0.18, '#FFD23A', 0, 1.1, 1.2);
    [[-0.7, '#3E6FB0'], [-1.2, '#E04A8F'], [0.7, '#6B8E5A'], [1.2, '#E8B84A']].forEach(([x, body], i) => s.person(x as number, -0.6, (x as number) < 0 ? Math.PI / 2 : -Math.PI / 2, { body: body as string, hair: '#2A1A12', y: 0.034 + 0 * i }));
    pad(6.0, 6.0, 0, 0, 0.18);
    // the hanging scoreboard: four screens round a cube, a lit rim under it, a name board above
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((r, i) => {
      const f = frame(0, 2.9, 0, r);
      f.box(2.0, 1.2, 0.1, '#07070C', 0, 0, 1.0, { group: 'ceiling' });
      f.box(1.88, 0.54, 0.01, GAMES[(i * 2) % 8]!.sky, 0, 0.27, 1.055, { unlit: true, group: 'ceiling' });
      f.box(1.88, 0.54, 0.01, GAMES[(i * 2) % 8]!.ground, 0, -0.27, 1.055, { unlit: true, group: 'ceiling' });
      f.box(0.5, 0.2, 0.01, GAMES[(i * 2) % 8]!.accent, 0.3, -0.2, 1.07, { unlit: true, group: 'ceiling' });
    });
    box(2.2, 0.06, 2.2, MAG, 0, 2.27, 0, { unlit: true, group: 'ceiling' });
    for (const x of [-1.0, 1.0]) for (const z of [-1.0, 1.0]) cyl(0.012, 0.012, 1.5, '#555555', x, 4.05, z, { group: 'ceiling' });
    box(2.4, 0.5, 0.08, '#05050A', 0, 4.1, 0, { group: 'ceiling' });
    box(2.5, 0.05, 0.1, AMB, 0, 3.85, 0, { unlit: true, group: 'ceiling' });
    box(2.5, 0.05, 0.1, AMB, 0, 4.35, 0, { unlit: true, group: 'ceiling' });
  }

  // ------------------------------------------------------------------------------------------------ north: the prize counter with its shelves, two lounge sofas
  {
    const zs = HZ - 0.35;
    [1.0, 1.7, 2.4, 3.1].forEach((y, r) => {
      box(7.4, 0.05, 0.5, '#E8E4F4', 0, y, zs);
      for (let i = 0; i < 17; i += 1) {
        const x = -3.6 + i * 0.45;
        const t = (i + r) % 4;
        if (t === 0) sph(0.13, PAL[(i + r) % 7]!, x, y + 0.165, zs);
        else if (t === 1) box(0.22, 0.28, 0.2, PAL[(i * 3 + r) % 7]!, x, y + 0.165, zs);
        else if (t === 2) {
          cyl(0.08, 0.1, 0.3, PAL[(i + 2) % 7]!, x, y + 0.175, zs);
          sph(0.08, '#F6D9B8', x, y + 0.38, zs);
        } else {
          box(0.16, 0.34, 0.14, '#222222', x, y + 0.195, zs);
          box(0.1, 0.1, 0.01, PAL[i % 7]!, x, y + 0.24, zs - 0.075, { unlit: true });
        }
      }
    });
    box(7.4, 0.04, 0.04, MAG, 0, 3.55, HZ - 0.2, { unlit: true, group: 'north' });
    neonBoard('north', 0, 3.95, 2.2, 0.62, AMB, 0.12);
    const bz = ARCADE_COUNTER.z;
    box(7.6, 1.0, 1.2, '#241B4A', 0, 0.5, bz);
    box(ARCADE_COUNTER.w, 0.06, ARCADE_COUNTER.d, '#E8E4F4', 0, 1.03, bz);
    box(7.5, 0.05, 0.05, CYA, 0, 0.1, bz - 0.6, { unlit: true });
    for (let i = 0; i < 14; i += 1) sph(0.1, PAL[i % 7]!, -3.25 + i * 0.5, 1.16, bz - 0.2);
    box(0.9, 0.5, 0.5, '#2A2A34', 3.0, 1.31, bz + 0.2);
    box(0.7, 0.3, 0.02, '#38E8A0', 3.0, 1.36, bz - 0.06, { unlit: true });
    s.person(-1.4, 9.0, Math.PI, { body: '#E04A8F', legs: '#1B1B22', hair: '#2A1A12' });
    s.person(1.4, 9.0, Math.PI, { body: '#3E6FB0', legs: '#1B1B22', hair: '#C9A15A' });
    pad(8.6, 2.4, 0, bz, 0.3);
    add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 6.8, size: [8, 3, 0.14], color: AMB });

    // the two sofas (their seat cushions are the layout's seats), a low table in front, a side table beside
    ARCADE_SOFA_X.forEach((cx, si) => {
      const f = frame(cx, 0, ARCADE_SOFA_Z, Math.PI);
      f.box(2.4, 0.4, 0.93, '#3A1B6A', 0, 0.2, 0);
      f.box(2.4, 0.5, 0.2, '#4A2A8A', 0, 0.65, -0.4);
      for (const sd of [-1, 1]) {
        f.box(0.2, 0.6, 0.97, '#2A1050', sd * 1.15, 0.3, 0);
        f.box(1.0, 0.16, 0.7, '#6A3AD1', sd * 0.55, 0.48, 0.05);
      }
      const tint = si === 0 ? MAG : CYA;
      cyl(0.4, 0.4, 0.04, '#E8E4F4', cx, 0.38, ARCADE_TABLE_Z);
      cyl(0.05, 0.05, 0.36, '#2A2A34', cx, 0.18, ARCADE_TABLE_Z);
      cyl(0.2, 0.2, 0.012, tint, cx, 0.426, ARCADE_TABLE_Z, { unlit: true });
      box(1.4, 0.5, 0.9, '#1A1438', cx * 1.262, 0.25, 9.2);
      neonBoard('north', cx, 3.2, 1.8, 0.5, VIO, 0.25);
      pad(3.2, 2.4, cx, 7.7, 0.26);
    });
  }

  // ------------------------------------------------------------------------------------------------ south: the entrance, token machines, rope
  {
    wallBox('south', 0, 1.2, 0.06, 3.2, 2.4, 0.12, '#0B0B12');
    wallBox('south', 0, 1.2, 0.14, 3.0, 2.3, 0.03, '#2F7C9E', { unlit: true });
    wallBox('south', 0, 1.2, 0.18, 0.05, 2.3, 0.05, '#22222C');
    wallBox('south', 0, 2.55, 0.07, 3.4, 0.07, 0.07, AMB, { unlit: true });
    neonBoard('south', 0, 3.2, 2.2, 0.62, AMB, 0.3);
    neonBoard('south', 0, 4.05, 5.6, 0.9, MAG, 0.3);
    for (const sd of [-1, 1]) {
      const f = frame(sd * 3.2, 0, -HZ + 0.55, 0);
      f.box(0.9, 1.7, 0.6, sd > 0 ? '#1B3A8A' : '#8A1B5A', 0, 0.85, 0);
      f.box(0.6, 0.3, 0.02, '#38E8A0', 0, 1.35, 0.31, { unlit: true });
      f.box(0.5, 0.06, 0.02, '#000000', 0, 0.9, 0.31);
      f.box(0.9, 0.05, 0.62, AMB, 0, 1.745, 0, { unlit: true });
      neonBoard('south', sd * 3.2, 2.3, 0.9, 0.3, AMB, 0.25);
      pad(1.6, 1.4, sd * 3.2, -9.2, 0.26);
    }
    s.stanchion(-1.6, -8.0, 1.6, -8.0);
  }

  // ------------------------------------------------------------------------------------------------ players and onlookers (decoration, not real players)
  const PEOPLE: ReadonlyArray<readonly [string, string]> = [['#C9566F', '#2A2D3E'], ['#3E6FB0', '#33384A'], ['#E8B84A', '#2A2D3E'], ['#6B8E5A', '#33384A'], ['#7B5AA6', '#2A2D3E'], ['#D9684A', '#3A3F55'], ['#44A8A0', '#2A2D3E'], ['#E04A8F', '#1B1B22']];
  const HAIRS = ['#2A1A12', '#6B4128', '#C9A15A', '#1A1A1A', '#B04A8A'];
  let pi = 0;
  const spots: Array<readonly [number, number]> = [];
  for (const [bx, bz, side] of [[-6, 4, -1], [-6, 4, 1], [6, 4, -1], [-6, -2, -1], [-6, -2, 1], [6, -2, 1], [6, 4, 1], [6, -2, -1]] as const) {
    for (const dx of [-2.2, -0.7, 1.4, 2.5]) {
      if (rnd() < 0.5) continue;
      const p = PEOPLE[pi % PEOPLE.length]!;
      s.person(bx + dx, bz + side * 1.05, side < 0 ? 0 : Math.PI, { body: p[0], legs: p[1], hair: HAIRS[pi % 5]! });
      spots.push([bx + dx, bz + side * 1.05]);
      pi += 1;
    }
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const r = 3.2 + rnd() * 0.6;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r * 0.8;
    if (z > 2.6 || spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 0.8)) continue;
    s.fan(x, z, a + Math.PI, i + 2, { up: i % 2 === 0 });
  }
  for (const z of [-1.2, 1.2, 3.6]) {
    const p = PEOPLE[(z * 5 + 20) % 8 | 0]!;
    s.person(9.4, z, Math.PI / 2, { body: p[0], legs: p[1], hair: HAIRS[Math.abs(z * 3) % 5 | 0]! });
  }
  for (const z of [-7.5, -5.4]) s.person(-HX + 2.1, z, -Math.PI / 2, { body: PEOPLE[Math.abs(z * 2) % 8 | 0]![0], legs: '#2A2D3E', hair: '#6B4128' });

  // ------------------------------------------------------------------------------------------------ roof: black with colour bars and track cans, seat boards and shadows
  box(2 * HX, 0.3, 2 * HZ, '#0A0714', 0, WALL_H + 0.15, 0, { group: 'ceiling' });
  for (let i = -4; i <= 4; i += 1) box(2 * HX, 0.05, 0.06, PAL[(i + 4) % 7]!, 0, WALL_H - 0.1, i * 2.2, { unlit: true, group: 'ceiling' });
  for (const z of [-6, 0, 6]) for (let i = -4; i <= 4; i += 2) {
    const c = PAL[(i + 5 + z / 2 + 14) % 7]!;
    cyl(0.02, 0.02, 0.28, '#222222', i * 2.6, WALL_H - 0.3, z + 0.5, { group: 'ceiling' });
    cyl(0.12, 0.1, 0.14, c, i * 2.6, WALL_H - 0.5, z + 0.5, { unlit: true, group: 'ceiling' });
  }
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised }, seat.x, seat.z);
    box(0.5, 0.05, 0.5, '#6A3AD1', seat.x, gy + 0.42, seat.z);
    blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }

  const signs: DecorSign[] = [
    { id: 'arcade-name', x: 0, y: 4.05, z: -HZ + 0.3, within: 45, group: 'south' },
    { id: 'arcade-door', x: 0, y: 3.2, z: -HZ + 0.3, within: 30, group: 'south' },
    { id: 'arcade-tokens', x: -3.2, y: 2.3, z: -HZ + 0.25, within: 16, group: 'south' },
    { id: 'arcade-tokens-east', x: 3.2, y: 2.3, z: -HZ + 0.25, within: 16, group: 'south' },
    { id: 'arcade-prizes', x: 0, y: 3.95, z: HZ - 0.12, within: 40, group: 'north' },
    { id: 'arcade-chill', x: -8.4, y: 3.2, z: HZ - 0.25, within: 20, group: 'north' },
    { id: 'arcade-chill-east', x: 8.4, y: 3.2, z: HZ - 0.25, within: 20, group: 'north' },
    { id: 'arcade-claw', x: -HX + 0.3, y: 3.4, z: -3.3, within: 28, group: 'west' },
    { id: 'arcade-hoops', x: HX - 0.3, y: 3.6, z: 3.0, within: 28, group: 'east' },
    { id: 'arcade-tournament', x: 0, y: 4.1, z: 0, within: 26, group: 'ceiling' },
    { id: 'arcade-race', x: -6, y: 2.6, z: 4, within: 18, group: 'ceiling' },
    { id: 'arcade-fight', x: 6, y: 2.6, z: 4, within: 18, group: 'ceiling' },
    { id: 'arcade-retro', x: -6, y: 2.6, z: -2, within: 18, group: 'ceiling' },
    { id: 'arcade-puzzle', x: 6, y: 2.6, z: -2, within: 18, group: 'ceiling' },
  ];

  return {
    venueId: 'game-arcade',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised,
    seatHeight: 0.56,
    signs,
    palette: { floor: '#241A48', wall: '#2B2150', fog: '#0A0714' },
    fog: { near: 40, far: 90 },
    light: { sky: '#A090F0', ground: '#3A3060', skyIntensity: 1.9, sun: '#D8D0FF', sunIntensity: 0.85 },
  };
}
