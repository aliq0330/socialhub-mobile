import { FESTIVAL_FOH, FESTIVAL_STAGE, FESTIVAL_STALLS, FESTIVAL_TABLES, FESTIVAL_TRUCKS, FESTIVAL_WHEEL } from '../../../engine/layouts/festival.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import { createNatureKit } from './naturekit.ts';
import { createStageKit, NEON } from './stagekit.ts';
import type { DecorSign, VenueDecor } from './types.ts';

/**
 * The festival ground at dusk, dressed: grass with trodden paths and a plaza in front of the main stage, the stage with its truss portal, LED wall, speaker stacks and a band, a crowd with
 * raised arms and glow sticks, the mixing tower, four food trucks with picnic tables, string lights and bunting, a Ferris wheel with eight gondolas, two market stalls, the ticket booths at the
 * gate, six bean bags on the chill lawn, trees and lamp posts. The sky is open (no ceiling, no walls); light is painted (unlit bulbs, beams and glows): no shadow maps, no point lights.
 * Engine coordinates; the stage is at +z, the gate at -z.
 */

const HX = 28;
const HZ = 22;
const BAG = ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A', '#7B5AA6', '#E07B39'] as const;
const TRUCK = ['#D9402B', '#F2C063', '#E07B39', '#3AA88A'] as const;
const FLAG = ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A', '#7B5AA6', '#E07B39'] as const;

export function buildFestivalDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 71);
  const { add, box, cyl, sph, blob, pad, frame, rnd, fairy } = k;
  const s = createStageKit(k);
  const n = createNatureKit(k);
  const ST = FESTIVAL_STAGE;
  const sy = ST.height;

  // ------------------------------------------------------------------------------------------------ ground: paths and plazas on the grass
  box(5, 0.012, 14, '#CDB88A', 0, 0.006, -12.5); // the path from the gate (top 0.012)
  box(26, 0.012, 3.4, '#CDB88A', -2, 0.006, -4.5); // the cross path
  box(24, 0.018, 8.4, '#BFA878', 0, 0.009, 10.2); // the plaza in front of the stage (top 0.018)
  box(28, 0.024, 4.4, '#CDB88A', -9.5, 0.012, -9.2); // the food court (top 0.024)
  box(7, 0.024, 10, '#CDB88A', 21, 0.012, 8); // the fairground (top 0.024)
  box(7, 0.012, 9, '#CDB88A', 24.5, 0.006, -2.2); // the market lane
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 10, size: [24, 10, 0.2], color: '#FF8AD0' });
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: -12, size: [8, 12, 0.1], color: '#FFB86B' });

  // ------------------------------------------------------------------------------------------------ the main stage
  {
    box(ST.w, sy, ST.d, '#2B2F3D', ST.x, sy / 2, ST.z); // the platform
    box(ST.w + 0.3, 0.1, 0.3, '#454B58', ST.x, sy + 0.01, ST.z - ST.d / 2); // the lip (top 1.26)
    box(ST.w - 0.4, 0.04, ST.d - 0.6, '#1B1E28', ST.x, sy + 0.02, ST.z + 0.1); // the stage floor (top 1.24)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.18, 0.18, 7.0, '#9AA3B2', sx * 8.8, 3.5 + sy, ST.z + sz * 2.6); // the four truss columns
    for (const sz of [-1, 1]) { // the roof portals along x at the front and at the back
      const z = ST.z + sz * 2.6;
      for (const dy of [-0.25, 0.25]) cyl(0.07, 0.07, 17.6, '#B8BCC6', 0, 7.0 + sy + dy, z, { rz: Math.PI / 2 });
      for (let i = 0; i < 14; i += 1) box(0.04, 0.7, 0.04, '#B8BCC6', -8.2 + i * 1.26, 7.0 + sy, z, { rz: i % 2 ? 0.7 : -0.7 });
    }
    for (const sx of [-1, 1]) for (const dy of [-0.25, 0.25]) cyl(0.07, 0.07, 5.2, '#B8BCC6', sx * 8.8, 7.0 + sy + dy, ST.z, { rx: Math.PI / 2 });
    const cans = [NEON.mag, NEON.cya, NEON.amb, NEON.vio, NEON.lim, NEON.blu];
    for (let i = 0; i < 12; i += 1) { // light cans under the front portal and their painted beams
      const x = -7.6 + i * 1.38; const c = cans[i % cans.length]!;
      cyl(0.02, 0.02, 0.3, '#333333', x, 6.6 + sy, ST.z - 2.6); cyl(0.13, 0.15, 0.3, '#1A1A20', x, 6.35 + sy, ST.z - 2.6); sph(0.1, c, x, 6.17 + sy, ST.z - 2.6, { unlit: true });
      add({ shape: 'shaft', x, y: 6.1 + sy, z: ST.z - 2.6, size: [0.9, 6.0, 5 + (i % 3), 0.34, 0.5], color: c, ry: Math.PI + (i - 5.5) * 0.06 });
    }
    // the LED wall at the back: a dark frame with rows of lit panels
    box(15, 5.4, 0.2, '#101319', ST.x, 3.8 + sy, ST.z + 2.55);
    for (let r = 0; r < 4; r += 1) for (let c = 0; c < 10; c += 1) box(1.35, 1.1, 0.04, [NEON.mag, NEON.vio, NEON.cya, NEON.blu][(r + c) % 4]!, -6.75 + c * 1.5, 2.5 + sy + r * 1.25, ST.z + 2.42, { unlit: true });
    for (const sx of [-1, 1]) { // speaker stacks on the stage edges
      for (let i = 0; i < 3; i += 1) s.speaker(sx * 8.0, sy + 0.4 + i * 0.85, ST.z - 1.2, 0, 1.2, 0.8, 0.9);
      for (let i = 0; i < 4; i += 1) s.speaker(sx * 8.0, 4.7 + sy + i * 0.0, ST.z - 1.2, 0, 1.0, 0.5, 0.6);
    }
    // the band: a drummer, a singer, a guitarist and a bass player
    box(1.8, 0.25, 1.8, '#3A3F55', 0, sy + 0.14, ST.z + 1.0); // the drum riser
    s.person(0, ST.z + 1.0, Math.PI, { body: '#E04A8F', legs: '#17120D', hair: '#2A1A12', sit: true, arms: true, y: sy + 0.27 });
    cyl(0.28, 0.28, 0.4, '#C8323C', 0, sy + 0.5, ST.z + 1.5); cyl(0.22, 0.22, 0.3, '#EDEDED', -0.7, sy + 0.5, ST.z + 0.5); cyl(0.4, 0.4, 0.04, '#E8B84A', 0.9, sy + 1.2, ST.z + 0.6);
    s.person(0, ST.z - 1.0, Math.PI, { body: '#F2C063', legs: '#2A2D3E', hair: '#C9A15A', y: sy, arms: true });
    s.person(-3.0, ST.z - 0.6, Math.PI, { body: '#3AA88A', legs: '#17120D', hair: '#B04A8A', y: sy });
    s.person(3.2, ST.z - 0.4, Math.PI, { body: '#2F8FD9', legs: '#17120D', hair: '#6B4128', y: sy });
    for (const x of [-3.0, 3.2]) box(0.1, 0.5, 0.5, '#8A5B38', x + 0.3, sy + 1.0, ST.z - 1.0, { ry: 0.3 }); // guitars
    cyl(0.015, 0.015, 1.5, '#9AA3B2', 0, sy + 0.75, ST.z - 1.6); // the microphone stand
    for (let i = 0; i < 6; i += 1) { const x = -5 + i * 2; box(0.7, 0.5, 0.5, '#15161B', x, sy + 0.3, ST.z + 1.9); } // amps along the back
    pad(ST.w + 2, ST.d + 2, ST.x, ST.z, 0.2);
  }

  // ------------------------------------------------------------------------------------------------ the crowd and the mixing tower
  {
    let fi = 0;
    for (let r = 0; r < 5; r += 1) for (let c = 0; c < 15; c += 1) { // the crowd stands on a loose grid, so nobody stands inside anybody else
      if (rnd() < 0.4) continue;
      s.fan(-8.4 + c * 1.2 + (rnd() - 0.5) * 0.3, 7.6 + r * 1.2 + (rnd() - 0.5) * 0.3, 0, fi, { up: rnd() < 0.55, glow: rnd() < 0.5 ? NEON.lim : NEON.mag });
      fi += 1;
    }
    const F = FESTIVAL_FOH;
    box(F.w, 1.2, F.d, '#2B2F3D', F.x, 0.6, F.z); // the base
    box(F.w - 0.4, 0.1, F.d - 0.4, '#454B58', F.x, 1.25, F.z); // the desk top (1.2 .. 1.3)
    box(F.w - 0.8, 0.5, 0.2, '#15161B', F.x, 1.55, F.z + F.d / 2 - 0.4, { rx: -0.4 }); // the mixing desk
    for (let i = 0; i < 8; i += 1) box(0.06, 0.04, 0.06, [NEON.lim, NEON.amb, NEON.mag][i % 3]!, F.x - 1.0 + i * 0.28, 1.84, F.z + F.d / 2 - 0.48, { unlit: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.05, 0.05, 2.0, '#9AA3B2', F.x + sx * 1.4, 1.2 + 1.0, F.z + sz * 1.1);
    box(F.w + 0.2, 0.1, F.d + 0.2, '#454B58', F.x, 3.25, F.z); // the little roof
    s.person(F.x - 0.5, F.z - 0.2, 0, { body: '#3AA88A', legs: '#17120D', hair: '#2A1A12', y: 1.2 });
    pad(F.w + 2, F.d + 2, F.x, F.z, 0.18);
  }

  // ------------------------------------------------------------------------------------------------ the food trucks, picnic tables and their stools
  {
    FESTIVAL_TRUCKS.forEach((t, i) => {
      const c = TRUCK[i % TRUCK.length]!;
      box(t.w, 2.3, t.d, c, t.x, 1.4, t.z); // the body (0.25 .. 2.55)
      box(t.w - 0.4, 0.12, t.d - 0.4, '#F2EBDD', t.x, 2.61, t.z); // the roof
      box(2.2, 0.6, 0.4, '#FFFFFF', t.x, 3.0, t.z + 0.3); // the roof sign box
      for (let j = 0; j < 5; j += 1) box(0.4, 0.4, 0.04, FLAG[(i + j) % FLAG.length]!, t.x - 0.8 + j * 0.4, 3.0, t.z + 0.52, { unlit: true });
      box(3.4, 0.9, 0.06, '#FFF3D0', t.x - 0.4, 1.7, t.z + t.d / 2 - 0.05 + 0.1, { unlit: true }); // the serving hatch, on the +z side
      box(3.8, 0.08, 0.9, c, t.x - 0.4, 2.35, t.z + t.d / 2 + 0.4, { rx: 0.2 }); // the awning
      box(3.6, 0.08, 0.4, '#E8E6DE', t.x - 0.4, 1.0, t.z + t.d / 2 + 0.2); // the counter
      box(1.0, 1.7, 0.06, '#8A5B38', t.x + 2.2, 1.1, t.z + t.d / 2 + 0.03); // the door
      for (const dx of [-2.2, 2.2]) for (const dz of [-1, 1]) cyl(0.35, 0.35, 0.22, '#17120D', t.x + dx, 0.35, t.z + dz * (t.d / 2 + 0.05), { rz: Math.PI / 2 * 0 + 0, rx: Math.PI / 2 }); // the wheels
      for (let j = 0; j < 4; j += 1) box(0.12, 0.4, 0.05, ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A'][j]!, t.x - 1.6 + j * 0.9, 0.5, t.z + t.d / 2 + 0.01 + 0.02); // painted stripes at the bottom
      s.person(t.x - 0.9, t.z + 0.6, Math.PI, { body: '#FFFFFF', legs: '#2A2D3E', hair: '#2A1A12', y: 0.3 });
    });
    for (const [x, z] of FESTIVAL_TABLES) {
      box(1.6, 0.06, 0.9, '#B8864F', x, 0.78, z);
      for (const dx of [-0.65, 0.65]) box(0.08, 0.75, 0.7, '#6B4128', x + dx, 0.375, z);
      cyl(0.03, 0.03, 1.8, '#F2EBDD', x, 1.6, z + 0.4); // the little parasol
      box(1.8, 0.04, 1.6, '#D9402B', x, 2.5, z + 0.4, { rx: 0.05 }); box(1.6, 0.04, 1.4, '#FFFFFF', x, 2.54, z + 0.4, { rx: 0.05 });
      sph(0.1, '#E04A8F', x - 0.3, 0.9, z); sph(0.1, '#F2C063', x + 0.3, 0.9, z + 0.1);
      pad(3.6, 2.4, x, z, 0.14);
    }
    // people queueing at the trucks
    [[-21.8, -9.4], [-21.2, -8.6], [-13.8, -9.2], [-6.4, -9.4], [-5.6, -8.5], [20.6, -9.4]].forEach(([x, z], i) => s.fan(x!, z!, 0, i + 20));
  }

  // ------------------------------------------------------------------------------------------------ the Ferris wheel
  {
    const W = FESTIVAL_WHEEL;
    const pt = (a: number, r: number) => [W.z + Math.sin(a) * r, W.hubY + Math.cos(a) * r] as const;
    for (const sx of [-1, 1]) {
      const x = W.x + sx * 0.7;
      for (const sz of [-1, 1]) s.rod(x, 0.2, W.z + sz * 3.2, x, W.hubY, W.z, 0.12, '#E8E6DE'); // the two A-frame legs on each side
      for (let i = 0; i < 24; i += 1) { const [z1, y1] = pt((i / 24) * Math.PI * 2, W.radius); const [z2, y2] = pt(((i + 1) / 24) * Math.PI * 2, W.radius); s.rod(x, y1, z1, x, y2, z2, 0.06, '#F2F2F5'); }
      for (let i = 0; i < 12; i += 1) { const [z1, y1] = pt((i / 12) * Math.PI * 2, W.radius); s.rod(x, y1, z1, x, W.hubY, W.z, 0.025, '#C8C8D0'); }
      for (let i = 0; i < 24; i += 1) { const [z1, y1] = pt((i / 24) * Math.PI * 2, W.radius); sph(0.07, [NEON.mag, NEON.cya, NEON.amb, NEON.lim][i % 4]!, x + sx * 0.05, y1, z1, { unlit: true }); }
    }
    box(1.8, 0.7, 0.7, '#E8E6DE', W.x, W.hubY, W.z, { rx: 0 }); // the hub
    cyl(0.18, 0.18, 1.6, '#9AA3B2', W.x, W.hubY, W.z, { rz: Math.PI / 2 });
    for (let i = 0; i < 8; i += 1) { // the gondolas hang from the rim
      const a = ((i + 0.5) / 8) * Math.PI * 2; const [z, y] = pt(a, W.radius);
      cyl(0.015, 0.015, 0.8, '#9AA3B2', W.x - 0.35, y - 0.4, z); cyl(0.015, 0.015, 0.8, '#9AA3B2', W.x + 0.35, y - 0.4, z);
      box(0.9, 0.7, 1.1, ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A'][i % 4]!, W.x, y - 0.95, z);
      box(0.96, 0.08, 1.16, '#F2EBDD', W.x, y - 0.56, z);
    }
    box(2.4, 1.0, 3.4, '#2F6FA8', W.x, 0.5, W.z + 4.3 - 4.3 + 0.0); // the machine house between the legs
    box(2.6, 0.12, 3.6, '#F2EBDD', W.x, 1.06, W.z);
    for (let i = 0; i < 6; i += 1) box(0.1, 0.4, 0.05, [NEON.mag, NEON.cya, NEON.amb][i % 3]!, W.x - 1.0 + i * 0.4, 0.55, W.z + 1.74, { unlit: true });
    pad(8, 9, W.x, W.z, 0.16);
    for (const [x, z] of [[17.5, 6], [18.0, 4.6], [17.3, 11]] as const) s.fan(x, z, Math.PI / 2, 40 + Math.round(z));
  }

  // ------------------------------------------------------------------------------------------------ market stalls, ticket booths and the gate
  {
    FESTIVAL_STALLS.forEach(([x, z], i) => {
      box(2.4, 0.9, 3.0, '#B8864F', x, 0.45, z); box(2.6, 0.06, 3.2, '#E8D9B8', x, 0.93, z);
      for (const dz of [-1.4, 1.4]) cyl(0.04, 0.04, 2.2, '#6B4128', x - 1.1, 1.1, z + dz);
      for (let j = 0; j < 6; j += 1) box(0.42, 0.06, 3.3, j % 2 ? '#FFFFFF' : TRUCK[i * 2 % 4]!, x - 1.0 + (j % 3) * 0.0 - 0.0 + j * 0.0 - 0.7 + j * 0.28, 2.3 - j * 0.04, z, { rz: 0.0 });
      for (let j = 0; j < 5; j += 1) { sph(0.14, FLAG[(j + i) % FLAG.length]!, x - 0.6 + (j % 2) * 0.5, 1.07, z - 1.0 + j * 0.5); } // goods on the counter
      s.person(x + 0.9, z - 0.4, -Math.PI / 2, { body: FLAG[i + 2]!, legs: '#2A2D3E', hair: '#2A1A12' });
    });
    pad(5, 8, 24.8, -0.5, 0.14);
    for (const sx of [-1, 1]) { // the ticket booths at the gate
      const x = sx * 5; const z = -19.8;
      box(2.2, 2.4, 2, sx < 0 ? '#2F6FA8' : '#D9402B', x, 1.2, z); box(2.5, 0.12, 2.3, '#F2EBDD', x, 2.46, z);
      box(1.2, 0.7, 0.06, '#9ADCF5', x, 1.5, z + 1.03, { unlit: true }); box(1.4, 0.05, 0.4, '#E8E6DE', x, 1.1, z + 1.18);
      s.person(x, z - 0.2, 0, { body: '#FFFFFF', legs: '#2A2D3E', hair: '#C9A15A' });
    }
    // the gate arch: two posts, a banner beam and flag tops
    for (const sx of [-1, 1]) { cyl(0.22, 0.26, 4.6, '#E8E6DE', sx * 3.0, 2.3, -20.6); sph(0.3, FLAG[(sx + 1) % 6]!, sx * 3.0, 4.8, -20.6); }
    box(6.6, 0.8, 0.3, '#7B5AA6', 0, 4.1, -20.6);
    for (let i = 0; i < 9; i += 1) sph(0.07, [NEON.mag, NEON.cya, NEON.amb][i % 3]!, -2.8 + i * 0.7, 3.75, -20.4, { unlit: true });
    for (const x of [-9, -4, 4, 9]) for (const [dx, dz] of [[0, 0]] as const) { box(0.5, 0.5, 0.5, '#8A5B38', x + dx, 0.25, -18.2 + dz); sph(0.3, '#3F7E4D', x, 0.7, -18.2); } // planters by the fence
    for (let x = -26; x <= 26; x += 4) { box(0.1, 1.3, 0.1, '#6B4128', x, 0.65, -21.4); }
    box(52, 0.08, 0.06, '#6B4128', 0, 1.0, -21.4); box(52, 0.08, 0.06, '#6B4128', 0, 0.5, -21.4);
  }

  // ------------------------------------------------------------------------------------------------ chill lawn bean bags (the seats) and the rest of the park
  for (const seat of layout.seats) {
    const i = seat.id.startsWith('l') ? Number(seat.id.slice(1)) - 1 : -1;
    if (i >= 0) {
      const c = BAG[i % BAG.length]!;
      cyl(0.5, 0.42, 0.4, c, seat.x, 0.2, seat.z); // the bean bag (top 0.40)
      sph(0.3, c, seat.x, 0.42, seat.z - 0.28);
      cyl(0.25, 0.25, 0.05, '#FFFFFF', seat.x, 0.42, seat.z); // the seat board
      blob(0.7, seat.x, seat.z, 0.28);
    } else {
      cyl(0.04, 0.04, 0.4, '#6B4128', seat.x, 0.2, seat.z);
      box(0.5, 0.05, 0.5, '#B8864F', seat.x, 0.42, seat.z); // the seat board
      blob(0.4, seat.x, seat.z, 0.26);
    }
  }
  box(8, 0.014, 14, '#5FA85A', -20, 0.007, 10, { unlit: false }); // the chill lawn: brighter grass (top 0.014)
  for (const [x, z, a] of [[-22.6, 6, 0.4], [-22.0, 12, -0.3]] as const) { box(1.6, 0.03, 1.0, '#E04A8F', x, 0.03, z, { ry: a }); box(1.2, 0.03, 0.8, '#FFFFFF', x + 0.2, 0.065, z + 0.2, { ry: a }); } // blankets
  s.person(-23, 8.6, 0.4, { body: '#7B5AA6', legs: '#2A2D3E', hair: '#2A1A12', sit: true });
  for (const [x, z] of [[-26, -4], [-26, 14], [26, 14], [26, -14], [-12, 18], [12, 18], [-26, 20], [26, 20], [-6, -17], [6, -17]] as const) n.tree(x, z, 3.8, 1.5, false);
  for (const [x, z] of [[-11, 4], [11, 4], [-4, -2], [4, -2], [-16, -2], [16, -2], [-11, -18], [11, -18]] as const) n.lampPost(x, z, 3.4, true);
  // string lights and bunting along three lines
  fairy(-24, 3.8, -8, -6, 3.8, -8, 22, 0.4, 'static'); fairy(-6, 3.8, -8, 14, 3.4, -8, 22, 0.4, 'static'); fairy(-12, 3.4, 4, 12, 3.4, 4, 26, 0.5, 'static');
  for (const [x1, z1, x2, z2] of [[-12, -4, 12, -4], [-24, 8, -24, 20], [22, -6, 22, -2]] as const) {
    for (let i = 0; i <= 18; i += 1) { const t = i / 18; box(0.2, 0.26, 0.02, FLAG[i % FLAG.length]!, x1 + (x2 - x1) * t, 3.2 - Math.sin(t * Math.PI) * 0.35, z1 + (z2 - z1) * t, { ry: Math.atan2(x2 - x1, z2 - z1) }); }
  }
  for (const [x, z] of [[-12, -4], [12, -4]] as const) cyl(0.05, 0.05, 3.3, '#6B4128', x, 1.65, z);

  const signs: DecorSign[] = [
    { id: 'festival-stage', x: 0, y: 9.4, z: ST.z - 2.6, within: 30 },
    { id: 'festival-gate', x: 0, y: 5.4, z: -20.6, within: 24 },
    { id: 'festival-food', x: -13.5, y: 3.7, z: -12.2, within: 22 },
    { id: 'festival-wheel', x: FESTIVAL_WHEEL.x, y: 18.0, z: FESTIVAL_WHEEL.z, within: 28 },
    { id: 'festival-market', x: 24.8, y: 3.0, z: -0.5, within: 20 },
    { id: 'festival-lawn', x: -20, y: 2.2, z: 10, within: 16 },
    { id: 'festival-mixer', x: 0, y: 4.0, z: FESTIVAL_FOH.z, within: 16 },
  ];

  return {
    venueId: 'festival',
    parts: k.parts,
    wallHeight: 20,
    ceilingHeight: null,
    raised: [],
    seatHeight: 0.46,
    signs,
    palette: { floor: '#5E9E58', wall: '#2F5A44', fog: '#F6C9A8', sky: '#F29A7B' },
    fog: { near: 55, far: 130 },
    light: { sky: '#FFD9C0', ground: '#6B5A7A', skyIntensity: 1.25, sun: '#FFB27A', sunIntensity: 0.9 },
  };
}
