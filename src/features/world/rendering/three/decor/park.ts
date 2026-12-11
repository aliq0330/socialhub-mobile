import { PARK_BELT, PARK_CHESS, PARK_FOUNTAIN, PARK_GAZEBO, PARK_OAKS, PARK_PICNIC, PARK_POND } from '../../../engine/layouts/park.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import { BLOOM, createNatureKit } from './naturekit.ts';
import { createStageKit } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The park, dressed: 50 m by 50 m of mown lawn inside a belt of forest. A paved plaza with a fountain in the middle, gravel paths from the south gate to the pond,
 * the gazebo and the playground, a pond with ducks, lilies, reeds and a rowing boat, flower beds, lamp posts, a picnic table, a chess table, four old oaks and a few visitors.
 * The sky is open: no ceiling, no walls, only the belt of trees that the layout makes solid. Light is painted (unlit lanterns, glows): no shadow maps, no point lights.
 * Engine coordinates; the benches and chairs are generated from the layout seats.
 */

const HX = 25;
const HZ = 25;
const SAND = '#E6D3A0';
const GRAVEL = '#D9C9A3';
const STONE = '#E2D8C4';
const WATER = '#4FA3C7';
const WOOD = '#8A5B38';

export function buildParkDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 83);
  const { add, box, cyl, sph, torus, disc, blob, pad, frame, rnd } = k;
  const s = createStageKit(k);
  const n = createNatureKit(k);
  const rr = (a: number, b: number) => a + (b - a) * rnd();

  // ------------------------------------------------------------------------------------------------ ground: mown stripes, gravel paths, plaza paving and inlay
  for (let i = 0; i < 11; i += 1) if (i % 2) box(4, 0.02, 44, '#62A860', -20 + i * 4, 0.0, 0); // darker mown stripes (top 0.01)
  // vertical paths have their top at 0.018, horizontal and diagonal ones at 0.028, so crossings never share a plane
  const path = (x0: number, z0: number, x1: number, z1: number, w = 2.4) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const a = Math.atan2(x1 - x0, z1 - z0);
    const vertical = Math.abs(x1 - x0) < 0.01;
    box(w, vertical ? 0.018 : 0.02, len, GRAVEL, (x0 + x1) / 2, vertical ? 0.009 : 0.018, (z0 + z1) / 2, { ry: a });
  };
  path(0, -22, 0, -4); // gate to the plaza
  path(0, 4, 0, 20, 2.0); // plaza to the north lawn
  path(-5, 2, -16, 2, 2.0); // plaza west, to the pond bench and the picnic lawn
  path(-11, 2, -11, 4.0, 2.0);
  path(-16, 2, -16, -4, 2.0);
  path(5, 2, 12, 9.6, 2.0); // plaza north-east to the gazebo
  path(5, 2, 20, 2, 2.0); // plaza east
  path(12, -4, 12, -8.5, 2.0);
  path(0, -12, 12, -12, 2.0); // the lawn road to the playground
  cyl(5.6, 5.6, 0.016, STONE, 0, 0.03, PARK_FOUNTAIN.z); // plaza paving (top 0.038)
  cyl(4.8, 4.8, 0.012, '#C9C2B2', 0, 0.042, PARK_FOUNTAIN.z); // inlay ring (top 0.048)
  cyl(3.3, 3.3, 0.014, STONE, PARK_GAZEBO.x, 0.02, PARK_GAZEBO.z); // gazebo floor
  cyl(3.0, 3.0, 0.012, '#C9C2B2', PARK_GAZEBO.x, 0.032, PARK_GAZEBO.z);
  box(5.6, 0.02, 5.6, SAND, 17, 0.012, -9.2); // playground sand pit (top 0.022)
  for (const [x, z, w, d] of [[17, -6.2, 5.6, 0.12], [17, -12.2, 5.6, 0.12]] as const) box(w, 0.1, d, WOOD, x, 0.05, z);
  box(0.12, 0.1, 6.0, WOOD, 14.2, 0.05, -9.2);
  box(0.12, 0.1, 6.0, WOOD, 19.8, 0.05, -9.2);
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: PARK_FOUNTAIN.z, size: [14, 14, 0.12], color: '#FFF1D0' });
  add({ shape: 'glow', x: -8, y: FLOOR_Y + 0.004, z: -10, size: [16, 12, 0.07], color: '#FFF1D0' });
  add({ shape: 'glow', x: 14, y: FLOOR_Y + 0.004, z: 14, size: [14, 12, 0.07], color: '#FFF1D0' });

  // ------------------------------------------------------------------------------------------------ the forest belt: dense trees along the four edges, hedges at the inner edge
  for (let i = 0; i < 110; i += 1) {
    const side = i % 4;
    const t = rr(-HX + 1, HX - 1);
    const off = rr(0.4, PARK_BELT - 0.5);
    const x = side === 0 ? -HX + off : side === 1 ? HX - off : t;
    const z = side === 2 ? HZ - off : side === 3 ? -HZ + off : t;
    if (side === 3 && Math.abs(x) < 2.6) continue; // the gate
    if (i % 3 === 0) n.pine(x, z, rr(3.8, 5.6), false);
    else n.tree(x, z, rr(1.6, 2.6), rr(1.1, 1.6), false);
  }
  const hedgeIn = HX - PARK_BELT - 0.4;
  n.hedgeZ(-hedgeIn, hedgeIn, -hedgeIn, 1.0, 0.6, '#2F6B3E', 'west');
  n.hedgeZ(-hedgeIn, hedgeIn, hedgeIn, 1.0, 0.6, '#2F6B3E', 'east');
  n.hedgeX(-hedgeIn, hedgeIn, hedgeIn, 1.0, 0.6, '#2F6B3E', 'north');
  n.hedgeX(-hedgeIn, -2.2, -hedgeIn, 1.0, 0.6, '#2F6B3E', 'south');
  n.hedgeX(2.2, hedgeIn, -hedgeIn, 1.0, 0.6, '#2F6B3E', 'south');
  // the gate: two stone pillars with lanterns, an iron arch and a sign board
  for (const sd of [-1, 1]) {
    box(0.7, 2.6, 0.7, '#B8B0A0', sd * 2.3, 1.3, -HZ + 3.2);
    box(0.9, 0.16, 0.9, '#8A8272', sd * 2.3, 2.68, -HZ + 3.2);
    box(0.26, 0.3, 0.26, '#FFF1D0', sd * 2.3, 2.94, -HZ + 3.2, { unlit: true });
  }
  torus(2.3, 0.06, '#2E3440', 0, 2.4, -HZ + 3.2, {}, Math.PI);
  box(3.6, 0.7, 0.1, '#3B2A1E', 0, 3.2, -HZ + 3.2);
  box(3.4, 0.5, 0.04, '#17120D', 0, 3.2, -HZ + 3.15);

  // ------------------------------------------------------------------------------------------------ fountain
  {
    const { x, z } = { x: PARK_FOUNTAIN.x, z: PARK_FOUNTAIN.z };
    cyl(1.45, 1.45, 0.5, '#E9E5DA', x, 0.25, z);
    torus(1.45, 0.07, '#C9A24A', x, 0.52, z, { rx: Math.PI / 2 });
    cyl(1.3, 1.3, 0.02, '#7FC8E8', x, 0.5, z, { unlit: true });
    cyl(0.4, 0.5, 0.5, '#E9E5DA', x, 0.75, z);
    cyl(0.3, 0.3, 0.02, '#9BD8F0', x, 1.0, z, { unlit: true });
    cyl(0.1, 0.14, 0.9, '#E9E5DA', x, 1.25, z);
    cyl(0.04, 0.02, 1.2, '#CFEFFF', x, 2.2, z, { unlit: true });
    for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2; cyl(0.025, 0.012, 0.8, '#CFEFFF', x + Math.sin(a) * 0.8, 0.95, z + Math.cos(a) * 0.8, { unlit: true }); sph(0.05, '#FFFFFF', x + Math.sin(a) * 1.1, 0.55, z + Math.cos(a) * 1.1, { unlit: true }); }
    pad(4.2, 4.2, x, z, 0.2);
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2 + 0.3; n.bench(x + Math.sin(a) * 4.2, z + Math.cos(a) * 4.2, a + Math.PI); } // benches round the plaza (decor; the ones you sit on are the layout's)
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; n.lampPost(x + Math.sin(a) * 5.9, z + Math.cos(a) * 5.9, 3.2, i % 2 === 0); }
  }

  // ------------------------------------------------------------------------------------------------ the pond: water, shore stones, lilies, reeds, ducks, a rowing boat, a bench
  {
    const p = PARK_POND;
    box(p.w, 0.026, p.d, WATER, p.x, 0.013, p.z); // top 0.026
    box(p.w - 2.2, 0.012, p.d - 2.0, '#3F8FB5', p.x, 0.032, p.z); // deeper middle (top 0.038)
    for (let i = 0; i < 26; i += 1) {
      const t = i / 26;
      const sidePick = i % 4;
      const px = sidePick < 2 ? p.x - p.w / 2 + t * p.w : p.x + (sidePick === 2 ? -p.w / 2 : p.w / 2);
      const pz = sidePick < 2 ? p.z + (sidePick === 0 ? -p.d / 2 : p.d / 2) : p.z - p.d / 2 + t * p.d;
      sph(0.3 + rnd() * 0.2, i % 2 ? '#9A9588' : '#B3AD9C', px, 0.15, pz);
    }
    for (let i = 0; i < 9; i += 1) { disc(0.25 + rnd() * 0.15, '#4F9A5C', p.x - 4 + rnd() * 8, 0.04, p.z - 3 + rnd() * 6, { rx: -Math.PI / 2 }); if (i % 3 === 0) sph(0.07, '#F7C6D8', p.x - 4 + rnd() * 8, 0.08, p.z - 3 + rnd() * 6); }
    for (let i = 0; i < 16; i += 1) cyl(0.015, 0.015, 0.9 + rnd() * 0.5, '#6B8E3A', p.x - 5.6 + (i % 4) * 0.12, 0.5, p.z + 2 + Math.floor(i / 4) * 0.2 + rnd() * 0.3);
    for (const [dx, dz, a] of [[-1.5, 0.6, 0.6], [2.4, -1.2, -0.4], [1.9, -1.6, -0.5]] as const) { // ducks
      const f = frame(p.x + dx, 0.03, p.z + dz, a);
      f.sph(0.13, '#F2EBDD', 0, 0.12, 0); f.sph(0.08, '#2F6B3E', 0, 0.26, 0.12); f.box(0.07, 0.03, 0.08, '#E8B84A', 0, 0.24, 0.2);
    }
    const bt = frame(p.x + 1.5, 0.03, p.z + 0.5, 0.5); // the rowing boat
    bt.box(0.8, 0.2, 2.2, '#B5643C', 0, 0.1, 0); bt.box(0.6, 0.04, 1.9, '#E8D9B8', 0, 0.22, 0); bt.box(0.04, 0.04, 1.4, '#6B4128', 0.5, 0.3, 0.2);
    // the jetty along the south shore (decor; it lies on the bank, inside the pond collider's edge band)
    box(0.9, 0.06, 1.0, WOOD, p.x + 1.0, 0.065, p.z - p.d / 2 - 0.5);
    n.bench(p.x, p.z - 5.6, 0); // the bench beside the pond (seats w1/w2 sit on it)
    n.flowerBed(p.x - 4.5, p.z - 6.1, 2.4, 0.9);
    n.flowerBed(p.x + 4.5, p.z - 6.1, 2.4, 0.9);
  }

  // ------------------------------------------------------------------------------------------------ the gazebo: eight posts, a roof of boards, a round table with a game of cards
  {
    const g = PARK_GAZEBO;
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      cyl(0.09, 0.09, 2.7, '#F2EBDD', g.x + Math.sin(a) * 3.3, 1.35, g.z + Math.cos(a) * 3.3);
      box(0.28, 0.12, 0.28, '#C9A24A', g.x + Math.sin(a) * 3.3, 0.06, g.z + Math.cos(a) * 3.3);
      for (let j = 0; j < 3; j += 1) sph(0.09, BLOOM[(i + j) % 6]!, g.x + Math.sin(a) * 3.3, 0.5 + j * 0.28, g.z + Math.cos(a) * 3.3 + 0.12);
      sph(0.05, '#FFF1D0', g.x + Math.sin(a) * 3.0, 2.55, g.z + Math.cos(a) * 3.0, { unlit: true });
    }
    cyl(0.1, 4.0, 1.1, '#9A3040', g.x, 3.25, g.z); // the roof: a cone and a ring of eaves
    torus(3.95, 0.07, '#F2EBDD', g.x, 2.72, g.z, { rx: Math.PI / 2 });
    cyl(0.04, 0.04, 0.5, '#C9A24A', g.x, 4.0, g.z);
    sph(0.1, '#C9A24A', g.x, 4.28, g.z);
    cyl(0.5, 0.5, 0.04, '#A56F4A', g.x, 0.74, g.z);
    cyl(0.07, 0.07, 0.72, '#6B4128', g.x, 0.36, g.z);
    for (let i = 0; i < 4; i += 1) box(0.12, 0.012, 0.18, i % 2 ? '#F4F1EA' : '#D9402B', g.x - 0.2 + (i % 2) * 0.2, 0.775, g.z - 0.1 + Math.floor(i / 2) * 0.2, { ry: i * 0.5 });
    for (const sd of ['b1', 'b2', 'b3', 'b4']) { const st = layout.seats.find((q) => q.id === sd)!; n.bench(st.x, st.z, st.rot); }
    n.flowerBed(g.x - 5.4, g.z - 2.5, 1.4, 4.0);
    n.flowerBed(g.x + 5.4, g.z + 2.5, 1.4, 4.0);
    sph(0.04, '#FFF1D0', g.x, 2.5, g.z, { unlit: true });
    pad(8, 8, g.x, g.z, 0.18);
  }

  // ------------------------------------------------------------------------------------------------ the playground: slide, swings, climbing frame, sandpit toys, a seesaw
  {
    const f = frame(12, 0, -10, 0);
    f.box(0.9, 0.1, 0.9, '#E8B84A', 0, 1.5, 1.2); // slide platform
    for (const [lx, ff] of [[-0.4, 0.8], [0.4, 0.8], [-0.4, 1.6], [0.4, 1.6]] as const) f.box(0.07, 1.5, 0.07, '#3E6FB0', lx, 0.75, ff);
    f.box(0.7, 0.04, 2.6, '#D9402B', 0, 0.8, -0.45, { rx: -0.45 }); // the slide itself leaning to -z
    for (const sd of [-1, 1]) f.box(0.05, 0.18, 2.6, '#B5302B', sd * 0.35, 0.82, -0.45, { rx: -0.45 });
    for (let i = 0; i < 6; i += 1) f.box(0.6, 0.04, 0.05, '#3E6FB0', 0, 0.2 + i * 0.22, 1.75); // ladder rungs
    pad(2.2, 4.0, 12, -10, 0.2);
    const sw = frame(17, 0, -12, 0); // the swing set along z
    for (const sd of [-1, 1]) for (const lx of [-0.18, 0.18]) sw.box(0.08, 2.4, 0.08, '#B5302B', lx, 1.2, sd * 1.8, { rx: 0 });
    sw.box(0.1, 0.1, 3.9, '#B5302B', 0, 2.38, 0);
    for (const dz of [-0.9, 0.9]) { sw.box(0.02, 1.9, 0.02, '#2E3440', 0, 1.4, dz); sw.box(0.4, 0.05, 0.16, '#3E6FB0', 0, 0.45, dz); }
    pad(3, 4.6, 17, -12, 0.18);
    box(2.0, 0.1, 2.0, '#B5302B', 17.5, 1.6, -6); // the climbing frame: four posts, platform, ropes
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]] as const) cyl(0.05, 0.05, 1.6, '#3E6FB0', 17.5 + dx, 0.8, -6 + dz);
    for (let i = 0; i < 5; i += 1) box(0.04, 0.04, 2.0, '#E8B84A', 17.5, 0.3 + i * 0.3, -6 - 1.0 + (i % 2) * 0.0, { rx: 0.0 });
    for (const [dx, dz, c] of [[-1.5, -0.8, '#E04A8F'], [-0.4, 1.0, '#3E6FB0'], [1.2, 0.2, '#F2C063']] as const) { cyl(0.12, 0.16, 0.14, c, 17 + dx, 0.09, -9.2 + dz); }
    box(0.25, 0.02, 2.0, '#E8B84A', 20.4, 0.7, -9.2, { rz: 0.0 }); // a seesaw: plank on a fulcrum
    box(0.2, 0.3, 0.2, '#3E6FB0', 20.4, 0.15, -9.2);
    for (let i = 0; i < 3; i += 1) s.person(15.2 + i * 1.4, -8.5 + (i % 2) * 1.2, i, { body: ['#E04A8F', '#3E6FB0', '#F2C063'][i]!, legs: '#2A2D3E', hair: '#6B4128' }); // children (full-size avatars scaled down is not possible: they stand by the rail)
  }

  // ------------------------------------------------------------------------------------------------ the picnic lawn: table, blanket, basket, chess table
  {
    const p = PARK_PICNIC;
    box(p.w, 0.06, p.d, WOOD, p.x, 0.78, p.z);
    for (const sd of [-1, 1]) { box(p.w - 0.2, 0.05, 0.3, WOOD, p.x, 0.36, p.z + sd * 0.82); box(0.08, 0.76, 0.9, '#6B4128', p.x + sd * (p.w / 2 - 0.15), 0.38, p.z); }
    box(0.5, 0.012, 0.4, '#D9402B', p.x - 0.4, 0.81, p.z, { ry: 0.2 }); // a red-checked napkin
    cyl(0.18, 0.2, 0.2, '#B5643C', p.x + 0.5, 0.91, p.z); // basket
    for (let i = 0; i < 3; i += 1) sph(0.07, ['#D9402B', '#F2C063', '#6B8E23'][i]!, p.x + 0.4 + i * 0.1, 1.04, p.z);
    for (const [sx, sz] of [[-1, -1], [1, -1]] as const) { box(1.6, 0.06, 0.3, WOOD, p.x + sx * 0.8, 0.38, p.z - 0.95); }
    box(2.0, 0.012, 2.6, '#E8E8F0', -12, 0.012, -11); // picnic blanket with stripes (tops 0.018 / 0.03)
    for (let i = 0; i < 4; i += 1) box(2.0, 0.012, 0.22, ['#D9402B', '#3E6FB0'][i % 2]!, -12, 0.024, -11.9 + i * 0.6);
    for (const [bx, bz] of [[-12.4, -10.6], [-11.6, -11.5]] as const) { box(0.5, 0.2, 0.4, '#F2EBDD', bx, 0.12, bz); }
    s.person(-12, -11.8, 0.4, { body: '#E04A8F', legs: '#2A2D3E', hair: '#2A1A12', sit: true });
    s.person(-12.8, -10.3, 2.6, { body: '#3E6FB0', legs: '#33384A', hair: '#C9A15A', sit: true });
    const c = PARK_CHESS; // the chess table: stone top with squares, two stone stools
    box(1.0, 0.08, 1.0, '#8A8272', c.x, 0.74, c.z);
    cyl(0.18, 0.22, 0.7, '#9A9588', c.x, 0.35, c.z);
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4; j += 1) box(0.2, 0.01, 0.2, (i + j) % 2 ? '#2A2A30' : '#E8D9B8', c.x - 0.3 + i * 0.2, 0.785, c.z - 0.3 + j * 0.2);
    for (const sd of [-1, 1]) { cyl(0.2, 0.2, 0.4, '#9A9588', c.x + sd * 1.0, 0.2, c.z); }
    s.person(c.x + 1.0, c.z, -Math.PI / 2, { body: '#6B8E5A', legs: '#33384A', hair: '#B0B6C4', sit: true, y: 0.0 });
    s.person(c.x - 1.0, c.z, Math.PI / 2, { body: '#C9566F', legs: '#2A2D3E', hair: '#2A1A12', sit: true });
  }

  // ------------------------------------------------------------------------------------------------ old oaks, flower beds along the paths, shrubs, lamp posts, signs, people
  for (const [x, z] of PARK_OAKS) { cyl(0.45, 0.6, 3.0, '#6B4A2A', x, 1.5, z); sph(2.6, '#3F7E4D', x, 4.6, z); sph(2.0, '#56995F', x + 1.7, 3.9, z + 0.6); sph(1.9, '#2F6B3E', x - 1.6, 4.0, z - 0.8); sph(1.6, '#6BAA55', x + 0.3, 6.2, z - 0.4); blob(3.2, x, z, 0.3); }
  for (const [x, z, w, d] of [[-3, -10, 2, 1], [3, -10, 2, 1], [-3, -16, 2, 1], [3, -16, 2, 1], [7.5, 6.2, 1.2, 2.4], [-6, 5.4, 2, 1.0], [6, 15, 3, 1]] as const) n.flowerBed(x, z, w, d);
  for (const [x, z] of [[-6, -3], [6, -3], [-2.5, 8], [2.5, 8], [14, 3], [-19, 4], [-9, -12], [8, -17], [-8, 18], [18, 17]] as const) n.bush(x, z, 0.55);
  for (const [x, z] of [[1.6, -18], [-1.6, -18], [1.6, -10], [-1.6, -10], [-1.6, -5], [1.6, -5], [-11, 6.2], [14, -4], [9, 10], [-14, 2.4], [0, 14], [0, 18]] as const) n.lampPost(x, z, 3.2);
  [[0, -19, 0.0, '#E04A8F'], [1.2, -16, 3.0, '#3E6FB0'], [-6, 4.6, 1.2, '#E8B84A'], [8, -2.5, 4.0, '#6B8E5A'], [-4, 10, 2.0, '#7B5AA6'], [13, 4, 3.5, '#D9684A'], [-16, -9.2, 2.0, '#44A8A0'], [4, -7, 0.5, '#B0B6C4']]
    .forEach(([x, z, r, c], i) => s.person(x as number, z as number, r as number, { body: c as string, legs: ['#2A2D3E', '#33384A', '#1E2030'][i % 3]!, hair: ['#2A1A12', '#6B4128', '#C9A15A', '#1A1A1A'][i % 4]! }));
  { const f = frame(-4, 0, 6.2, 0.4); f.box(0.3, 0.2, 0.55, '#8A5B38', 0, 0.2, 0); f.sph(0.12, '#E8B84A', 0, 0.38, 0.28); } // a dog on the grass

  const signs: DecorSign[] = [
    { id: 'park-gate', x: 0, y: 3.2, z: -HZ + 3.15, within: 30 },
    { id: 'park-fountain', x: PARK_FOUNTAIN.x, y: 2.9, z: PARK_FOUNTAIN.z, within: 18 },
    { id: 'park-pond', x: PARK_POND.x, y: 1.7, z: PARK_POND.z - PARK_POND.d / 2 - 0.4, within: 20 },
    { id: 'park-gazebo', x: PARK_GAZEBO.x, y: 4.4, z: PARK_GAZEBO.z, within: 20 },
    { id: 'park-playground', x: 17, y: 2.9, z: -12, within: 20 },
    { id: 'park-picnic', x: PARK_PICNIC.x, y: 1.5, z: PARK_PICNIC.z, within: 14 },
    { id: 'park-chess', x: PARK_CHESS.x, y: 1.6, z: PARK_CHESS.z, within: 14 },
  ];
  for (const seat of layout.seats) { // seat boards and shadows (the picnic seats are plank benches)
    const gy = groundHeight({ raised: [] }, seat.x, seat.z);
    box(0.5, 0.05, 0.5, seat.id.startsWith('n') ? '#A87848' : '#A06A40', seat.x, gy + 0.42, seat.z);
    blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }

  return {
    venueId: 'park',
    parts: k.parts,
    wallHeight: 10,
    ceilingHeight: null,
    raised: [],
    seatHeight: 0.46,
    signs,
    palette: { floor: '#6DB36B', wall: '#2F6B3E', fog: '#BFE3F5', sky: '#8EC8F0' },
    fog: { near: 55, far: 120 },
    light: { sky: '#E8F4FF', ground: '#6A8A5A', skyIntensity: 1.7, sun: '#FFF1D0', sunIntensity: 1.0 },
  };
}
