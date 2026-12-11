import { STADIUM_HALF, STADIUM_PITCH, STADIUM_RISE, STADIUM_ROWS, STADIUM_SEAT_XS, STADIUM_TIERS, stadiumRowHeight, stadiumRowZ } from '../../../engine/layouts/stadium.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import { createNatureKit } from './naturekit.ts';
import { createStageKit } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The stadium, dressed: a mown pitch with its lines, goals, 22 players, a referee and a ball; two stepped stands of 100 seats (red north, blue south) with a crowd between the seats,
 * team benches, advertising boards, a big scoreboard and a clock, four floodlight towers, snack kiosks at the east end and the main gate with ticket booths at the west end.
 * The sky is open: no ceiling, no walls, no roof over the stands (the camera must see the seats). Light is painted (unlit lamps and glows), no shadow maps and no point lights.
 * Engine coordinates; the stands rise away from the pitch (north towards +z, south towards -z).
 */

const HX = 30;
const HZ = 22;
const CONCRETE = '#B9B6AE';
const CONCRETE_DARK = '#9A978F';
const RED = '#C8323C';
const BLUE = '#2F63C8';
const WHITE = '#F4F4F2';
const FENCE = '#2E3440';
const SHIRTS = ['#C8323C', '#2F63C8', '#F2C063', '#3AA88A', '#E8E8E8', '#7B5AA6', '#E07B39'] as const;

export function buildStadiumDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 61);
  const { add, box, cyl, sph, blob, pad, frame, rnd } = k;
  const s = createStageKit(k);
  const n = createNatureKit(k);
  const { hx: PX, hz: PZ } = STADIUM_PITCH;

  // ------------------------------------------------------------------------------------------------ pitch: apron, mown stripes, lines
  box(2 * PX + 4, 0.018, 2 * PZ + 2.4, '#3E8A44', 0, 0.009, 0); // grass apron (top 0.018)
  for (let i = 0; i < 8; i += 1) box((2 * PX) / 8, 0.01, 2 * PZ, i % 2 ? '#4FA14E' : '#5CB35A', -PX + (i + 0.5) * ((2 * PX) / 8), 0.023, 0); // mown stripes (top 0.028)
  const line = (w: number, d: number, x: number, z: number, top: number) => box(w, 0.006, d, WHITE, x, top - 0.003, z);
  for (const sz of [-1, 1]) line(2 * PX + 0.12, 0.12, 0, sz * PZ, 0.038); // touchlines
  for (const sx of [-1, 1]) line(0.12, 2 * PZ, sx * PX, 0, 0.038); // goal lines
  line(0.12, 2 * PZ, 0, 0, 0.044); // middle line
  for (let i = 0; i < 20; i += 1) { const a = (i / 20) * Math.PI * 2; box(1.9, 0.006, 0.12, WHITE, Math.sin(a) * 3.0, 0.047, Math.cos(a) * 3.0, { ry: a + Math.PI / 2 }); } // centre circle
  cyl(0.18, 0.18, 0.006, WHITE, 0, 0.049, 0); // centre spot
  for (const sx of [-1, 1]) { // penalty area and six-yard box
    const e = sx * PX;
    line(0.12, 8.4 * 2 - 0.0, e - sx * 5.5, 0, 0.05); line(5.5, 0.12, e - sx * 2.75, 8.4 - 0.0, 0.05); line(5.5, 0.12, e - sx * 2.75, -8.4, 0.05);
    line(0.12, 7.2, e - sx * 2.0, 0, 0.056); line(2.0, 0.12, e - sx * 1.0, 3.6, 0.056); line(2.0, 0.12, e - sx * 1.0, -3.6, 0.056);
    cyl(0.14, 0.14, 0.006, WHITE, e - sx * 4.0, 0.059, 0);
  }

  // ------------------------------------------------------------------------------------------------ goals
  for (const sx of [-1, 1]) {
    const e = sx * PX;
    for (const sz of [-1, 1]) { cyl(0.06, 0.06, 2.44, WHITE, e, 1.22, sz * 3.66); cyl(0.04, 0.04, 2.0, WHITE, e + sx * 2.0, 1.0, sz * 3.66); box(0.05, 0.05, 2.0, WHITE, e + sx, 2.4, sz * 3.66, { ry: 0 }); }
    cyl(0.06, 0.06, 7.32, WHITE, e, 2.44, 0, { rx: Math.PI / 2 });
    box(0.03, 2.4, 7.3, '#EDEDED', e + sx * 2.0, 1.2, 0, { unlit: true }); // the net at the back
    box(2.0, 0.03, 7.3, '#EDEDED', e + sx, 2.4 + 0.04, 0, { unlit: true }); // the net on top
    for (const sz of [-1, 1]) box(2.0, 2.4, 0.03, '#EDEDED', e + sx, 1.2, sz * 3.66 + sz * 0.04, { unlit: true }); // the nets at the sides
  }

  // ------------------------------------------------------------------------------------------------ the players, the referee and the ball
  const home: ReadonlyArray<readonly [number, number]> = [[-20, 0], [-14, -7], [-14, -2.5], [-14, 2.5], [-14, 7], [-6, -8], [-6, -3], [-6, 3], [-6, 8], [-1, -2], [-1, 2]];
  const away: ReadonlyArray<readonly [number, number]> = [[20, 0], [14, -7], [14, -2.5], [14, 2.5], [14, 7], [6, -8], [6, -3], [6, 3], [6, 8], [3.5, -2], [3.5, 3]];
  home.forEach(([x, z], i) => s.person(x, z, Math.PI / 2 - (i % 3) * 0.2, { body: RED, legs: '#F4F4F2', hair: ['#2A1A12', '#6B4128', '#C9A15A'][i % 3]!, arms: i % 4 === 0 }));
  away.forEach(([x, z], i) => s.person(x, z, -Math.PI / 2 + (i % 3) * 0.2, { body: BLUE, legs: '#1B2A55', hair: ['#1A1A1A', '#4A2E22', '#B04A8A'][i % 3]!, arms: i % 5 === 0 }));
  s.person(0, 4.6, 0.5, { body: '#F2C063', legs: '#17120D', hair: '#2A1A12' }); // the referee
  sph(0.11, WHITE, 0.4, 0.11, 0.4); // the ball

  // ------------------------------------------------------------------------------------------------ the two stands: steps, rows of seats and a crowd
  const treads: Array<{ z: number; row: number; sign: 1 | -1 }> = [];
  for (const sign of [1, -1] as const) for (let r = 0; r < STADIUM_ROWS; r += 1) treads.push({ z: sign * stadiumRowZ(r), row: r, sign });
  for (const t of treads) {
    const h = stadiumRowHeight(t.row);
    // the tread under one row: 1.5 m deep, from half a metre in front of the seats to a metre behind them
    if (h > 0.02) box(2 * STADIUM_HALF, h, 1.5, t.row % 2 ? CONCRETE : '#C4C1B9', 0, h / 2, t.z + t.sign * 0.2);
    // a painted step edge at the front of every tread
    if (t.row > 0) box(2 * STADIUM_HALF - 0.6, 0.01, 0.1, '#F2C063', 0, h + 0.006, t.z - t.sign * 0.5, { unlit: true });
  }
  box(2 * STADIUM_HALF, 0.012, 1.6, CONCRETE, 0, 0.006, 12.5); box(2 * STADIUM_HALF, 0.012, 1.6, CONCRETE, 0, 0.006, -12.5); // the walkway between the boards and the first row (top 0.012)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // the side walls of the stands
    const wx = sx * (STADIUM_HALF + 0.2);
    box(0.2, 1.8 + 0.5 * 0, 9.4, CONCRETE_DARK, wx, 0.9, sz * 16.8);
    box(0.28, 0.1, 9.4, '#E8E6DE', wx, 1.85, sz * 16.8);
  }
  for (const sz of [-1, 1]) { // the fence at the back of each stand
    const zb = sz * 21.7; const h = stadiumRowHeight(STADIUM_ROWS - 1);
    box(2 * STADIUM_HALF + 0.6, 0.06, 0.08, FENCE, 0, h + 1.15, zb); box(2 * STADIUM_HALF + 0.6, 0.06, 0.08, FENCE, 0, h + 0.55, zb);
    for (let x = -STADIUM_HALF; x <= STADIUM_HALF + 0.01; x += 2.1) cyl(0.04, 0.04, 1.2, FENCE, x, h + 0.6, zb);
  }
  const rows = layout.seats;
  for (const seat of rows) {
    const gy = groundHeight({ raised: STADIUM_TIERS }, seat.x, seat.z);
    const north = seat.id.startsWith('n');
    const c = north ? RED : BLUE;
    box(0.5, 0.05, 0.5, c, seat.x, gy + 0.42, seat.z); // the seat board
    const f = frame(seat.x, gy, seat.z, seat.rot);
    f.box(0.5, 0.42, 0.06, c, 0, 0.64, -0.27); // the back rest behind it
    f.box(0.4, 0.3, 0.04, '#2E3440', 0, 0.22, -0.2); // the riser under the seat
    blob(0.4, seat.x, seat.z, 0.28, { y: gy + FLOOR_Y });
  }
  // the crowd: between the seats and in the gaps, scarves and raised arms
  for (const sign of [1, -1] as const) {
    for (let r = 0; r < STADIUM_ROWS; r += 1) {
      const z = sign * stadiumRowZ(r);
      const gy = stadiumRowHeight(r);
      for (const x of [-9.75, -8.25, -6.75, -5.25, 5.25, 6.75, 8.25, 9.75, -11.4, 11.4]) {
        if (rnd() < 0.42) continue;
        box(1.0, 0.04, 0.5, '#4A4F5A', x, gy + 0.38, z);
        s.person(x, z, sign > 0 ? Math.PI : 0, { body: SHIRTS[Math.floor(rnd() * SHIRTS.length)]!, legs: '#2A2D3E', hair: ['#2A1A12', '#6B4128', '#C9A15A', '#1A1A1A'][Math.floor(rnd() * 4)]!, sit: true, y: gy - 0.04, arms: rnd() < 0.3 });
      }
    }
  }
  void STADIUM_RISE; void STADIUM_SEAT_XS;

  // ------------------------------------------------------------------------------------------------ advertising boards, team benches
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const x0 = sx * 8.0;
    box(9.2, 0.9, 0.14, '#1F2430', x0, 0.45, sz * 11.9);
    for (let i = 0; i < 4; i += 1) box(2.1, 0.5, 0.02, ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A'][(i + (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0)) % 4]!, x0 - 3.45 + i * 2.3, 0.52, sz * 11.9 - sz * 0.08, { unlit: true });
  }
  for (const sx of [-1, 1]) { // the team benches
    const x = sx * 19.5; const z = -12.2;
    box(4, 0.1, 1.6, '#3A4252', x, 2.3, z); // roof
    for (const dx of [-1.9, 1.9]) cyl(0.05, 0.05, 2.3, '#9AA3B2', x + dx, 1.15, z + 0.7);
    box(3.8, 0.9, 0.04, '#9ADCF5', x, 1.2, z + 0.78, { unlit: true }); // the clear back screen
    box(3.6, 0.1, 0.5, sx < 0 ? RED : BLUE, x, 0.45, z + 0.3);
    for (let i = 0; i < 4; i += 1) s.person(x - 1.35 + i * 0.9, z + 0.3, 0, { body: sx < 0 ? RED : BLUE, legs: '#17120D', hair: '#2A1A12', sit: true, y: 0.0 });
    pad(4.6, 2.4, x, z, 0.16);
  }

  // ------------------------------------------------------------------------------------------------ floodlight towers
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 26.8; const z = sz * 18.4;
    cyl(0.28, 0.4, 17, '#8A92A0', x, 8.5, z);
    box(4.0, 0.2, 0.8, '#454B58', x, 17.3, z, { ry: Math.atan2(-sx * 1, sz * 0.7) * 0 });
    for (let r = 0; r < 3; r += 1) for (let c = 0; c < 4; c += 1) box(0.7, 0.5, 0.2, '#FFF6D6', x - 1.5 + c, 18.0 + r * 0.6, z, { unlit: true });
    box(3.9, 1.9, 0.14, '#2A2E38', x, 18.6, z + sz * 0.18);
    add({ shape: 'glow', x: sx * 18, y: FLOOR_Y + 0.004, z: sz * 6, size: [12, 10, 0.12], color: '#FFF6D6' });
  }

  // ------------------------------------------------------------------------------------------------ scoreboard, east kiosks, west gate
  {
    for (const sz of [-1, 1]) cyl(0.2, 0.25, 6.0, '#454B58', 28.4, 3.0, sz * 4.5);
    box(0.5, 3.2, 11, '#17120D', 28.4, 7.6, 0);
    box(0.1, 1.2, 3.2, '#FF9A3C', 28.1, 8.2, -3.1, { unlit: true }); box(0.1, 1.2, 3.2, '#FF9A3C', 28.1, 8.2, 3.1, { unlit: true });
    box(0.1, 0.9, 1.6, '#FFFFFF', 28.1, 8.2, 0, { unlit: true });
    box(0.1, 0.5, 9.4, '#2F8FD9', 28.1, 6.6, 0, { unlit: true });
    for (const sz of [-1, 1]) { // the two kiosks
      const z = sz * 7; const x = 26.6;
      box(2.4, 2.4, 3, sz > 0 ? '#E0AC4A' : '#D9684A', x, 1.2, z);
      box(2.8, 0.14, 3.4, '#F2EBDD', x, 2.5, z);
      box(0.06, 0.9, 2.2, '#FFF3D0', x - 1.23, 1.5, z, { unlit: true });
      for (let i = 0; i < 4; i += 1) box(0.04, 0.3, 0.4, ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A'][i]!, x - 1.3, 0.95, z - 0.75 + i * 0.5);
      s.person(x - 2.2, z - 0.8, Math.PI / 2, { body: '#E04A8F', legs: '#2A2D3E', hair: '#2A1A12' }); s.person(x - 3.0, z + 0.4, Math.PI / 2, { body: '#3AA88A', legs: '#2A2D3E', hair: '#C9A15A' });
      pad(4, 4.4, x - 1.5, z, 0.16);
    }
    // the gate: two pillars, a lintel, turnstiles and two ticket booths
    for (const sz of [-1, 1]) { box(1.4, 5.2, 1.4, CONCRETE, -28.8, 2.6, sz * 3.2); box(1.6, 0.3, 1.6, '#E8E6DE', -28.8, 5.35, sz * 3.2); }
    box(1.3, 1.0, 7.6, RED, -28.8, 5.2, 0);
    box(0.08, 0.5, 6.4, '#FFFFFF', -27.95, 5.2, 0, { unlit: true });
    for (let i = 0; i < 3; i += 1) { const z = -1.5 + i * 1.5; box(0.1, 1.0, 0.1, '#9AA3B2', -28.6, 0.5, z); box(0.9, 0.08, 0.08, '#2F8FD9', -28.6, 1.0, z, { ry: 0.6 + i * 0.5 }); }
    for (const sz of [-1, 1]) {
      const z = sz * 5.5;
      box(1.8, 2.4, 2, '#2F6FA8', -28.4, 1.2, z); box(2.0, 0.12, 2.2, '#F2EBDD', -28.4, 2.5, z);
      box(0.06, 0.9, 1.4, '#9ADCF5', -27.5, 1.5, z, { unlit: true });
    }
    pad(4, 14, -27, 0, 0.14);
    n.lampPost(-24, -9, 3.2, false); n.lampPost(-24, 9, 3.2, false);
    for (const z of [-5, 5]) n.bush(-25, z); // planters by the gate
  }

  // ------------------------------------------------------------------------------------------------ flags on the stand rims
  for (const sign of [1, -1] as const) for (const x of [-12, -6, 6, 12]) {
    const h = stadiumRowHeight(STADIUM_ROWS - 1);
    cyl(0.03, 0.03, 3.0, '#C8C8D0', x, h + 1.5, sign * 21.7 + sign * 0.2);
    box(1.0, 0.6, 0.03, sign > 0 ? RED : BLUE, x + 0.5, h + 2.5, sign * 21.9);
  }

  const signs: DecorSign[] = [
    { id: 'stadium-gate', x: -28.8, y: 6.4, z: 0, within: 26 },
    { id: 'stadium-north', x: 0, y: 3.4, z: 17.0, within: 24 },
    { id: 'stadium-south', x: 0, y: 3.4, z: -17.0, within: 24 },
    { id: 'stadium-scoreboard', x: 28.4, y: 9.6, z: 0, within: 26 },
    { id: 'stadium-kiosk', x: 26.6, y: 3.0, z: 7, within: 18 },
    { id: 'stadium-bench', x: 19.5, y: 3.0, z: -12.2, within: 16 },
  ];

  return {
    venueId: 'stadium',
    parts: k.parts,
    wallHeight: 20,
    ceilingHeight: null,
    raised: STADIUM_TIERS,
    seatHeight: 0.46,
    signs,
    palette: { floor: '#A8A59D', wall: '#6A7080', fog: '#CFE8F7', sky: '#8EC8F0' },
    fog: { near: 70, far: 150 },
    light: { sky: '#EAF6FF', ground: '#B8B4A8', skyIntensity: 1.6, sun: '#FFF1D0', sunIntensity: 1.1 },
  };
}
