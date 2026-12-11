import { MALL_ESCALATOR, MALL_FOUNTAIN, MALL_INFO, MALL_KIOSKS, MALL_PLANTERS, MALL_SHOP, MALL_SHOPS, MALL_TABLES } from '../../../engine/layouts/shoppingMall.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import { createStageKit } from './stagekit.ts';
import { groundHeight, type DecorSign, type VenueDecor } from './types.ts';

/**
 * The shopping mall, dressed: a 44 m by 30 m hall with a skylight roof, a marble floor with a compass medallion round the fountain, three shops along the north wall
 * (clothing, a food court with two tables, electronics) and two along the south wall (books, sports) with the entrance hall between them, two kiosks, four big planters,
 * an information desk, an escalator in the north-east corridor, benches facing the fountain and about twenty shoppers.
 * Light is painted (unlit panes, bulbs and signs, sun shafts): no shadow maps, no point lights. Engine coordinates; the benches and chairs are generated from the layout seats.
 */

const HX = 22;
const HZ = 15;
const WALL_H = 7;
const CREAM = '#F0ECE4';
const STONE = '#DCD6C8';
const STONE2 = '#C9C2B2';
const STEEL = '#3A3F4A';
const GOLD = '#C9A24A';
const GLASS = '#CFE8F7';
const WARM = '#FFE3B0';
const WOOD = '#8A5B38';
const GREEN = '#3F7E4D';
const GREEN2 = '#56995F';

interface Shop { id: string; sign: string; color: string; accent: string; ids: string }
const SHOP_STYLE: Record<string, Shop> = {
  clothing: { id: 'clothing', sign: 'mall-clothing', color: '#D9688A', accent: '#FFE3EC', ids: 'a' },
  food: { id: 'food', sign: 'mall-food', color: '#E8B84A', accent: '#FFF3D0', ids: 'b' },
  tech: { id: 'tech', sign: 'mall-tech', color: '#3E6FB0', accent: '#BFD9F2', ids: 'c' },
  books: { id: 'books', sign: 'mall-books', color: '#2F6B66', accent: '#D9EDE8', ids: 'd' },
  sports: { id: 'sports', sign: 'mall-sports', color: '#D9684A', accent: '#FFE0D4', ids: 'e' },
};

export function buildShoppingMallDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 61);
  const { add, box, cyl, sph, torus, blob, pad, wallBox, frame, rnd } = k;
  const s = createStageKit(k);

  // ------------------------------------------------------------------------------------------------ floor: marble squares, compass medallion, gold inlay
  for (let ix = 0; ix < 22; ix += 1) for (let iz = 0; iz < 15; iz += 1) {
    if ((ix + iz) % 2 === 1) box(1.96, 0.01, 1.96, STONE2, -HX + 1 + ix * 2, 0.005, -HZ + 1 + iz * 2);
  }
  { // the medallion: dark ring, light ring, a thin gold ring (tops 0.022 / 0.034 / 0.046 / 0.058)
    cyl(5.2, 5.2, 0.012, '#3C4650', 0, 0.016, 0);
    cyl(4.8, 4.8, 0.012, '#EFE9DC', 0, 0.028, 0);
    cyl(4.4, 4.4, 0.012, '#3C4650', 0, 0.04, 0);
    cyl(4.0, 4.0, 0.012, '#EFE9DC', 0, 0.052, 0);
    torus(4.6, 0.03, GOLD, 0, 0.07, 0, { rx: Math.PI / 2 });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      box(0.14, 0.012, 1.8, i % 2 ? GOLD : '#7A8A9A', Math.sin(a) * 3.6, 0.066, Math.cos(a) * 3.6, { ry: a });
    }
  }
  for (const z of [-6.4, 6.4]) box(30, 0.012, 0.12, GOLD, 0, 0.016, z); // gold inlay lines along the promenades
  box(2.6, 0.016, 2.0, '#6A4B3A', 0, 0.012, -14.0); // entrance mat
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 0, size: [16, 16, 0.14], color: WARM });
  for (const [x, z] of [[-14, 0], [14, 0], [0, -9.5], [0, 9]] as const) add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [10, 6, 0.09], color: WARM });

  // ------------------------------------------------------------------------------------------------ walls: stone base, glass clerestory, pilasters, banners
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const long = side === 'north' || side === 'south' ? 2 * HX : 2 * HZ;
    wallBox(side, 0, 0.55, 0.06, long, 1.1, 0.12, '#4A5560');
    wallBox(side, 0, 1.14, 0.08, long, 0.05, 0.16, GOLD);
    wallBox(side, 0, 4.4, 0.04, long - 0.4, 1.4, 0.04, GLASS, { unlit: true }); // a band of high windows
    wallBox(side, 0, 5.15, 0.07, long, 0.09, 0.1, '#FFFFFF');
    wallBox(side, 0, 3.65, 0.07, long, 0.09, 0.1, '#FFFFFF');
    for (let a = -long / 2 + 2; a < long / 2; a += 4) wallBox(side, a, 4.4, 0.085, 0.1, 1.5, 0.1, '#FFFFFF');
    wallBox(side, 0, WALL_H - 0.3, 0.1, long, 0.4, 0.2, CREAM);
    wallBox(side, 0, WALL_H - 0.55, 0.12, long, 0.06, 0.24, GOLD);
  }
  for (let a = -20; a <= 20; a += 8) { // pilasters on the long walls with hanging banners in between
    for (const side of ['north', 'south'] as const) wallBox(side, a, 3.0, 0.2, 0.6, 5.8, 0.4, CREAM);
  }
  for (const side of ['east', 'west'] as const) for (const z of [-12, -6, 0, 6, 12]) wallBox(side, z, 3.0, 0.2, 0.6, 5.8, 0.4, CREAM);
  for (const side of ['east', 'west'] as const) for (const z of [-9, -3, 3, 9]) {
    wallBox(side, z, 2.9, 0.1, 1.6, 2.4, 0.05, ['#D9688A', '#3E6FB0', '#E8B84A', '#2F6B66'][(z + 9) / 6 | 0]!);
    wallBox(side, z, 2.9, 0.14, 1.2, 0.5, 0.04, '#FFFFFF');
    wallBox(side, z, 3.7, 0.14, 0.3, 0.7, 0.04, GOLD);
  }
  // sun through the high windows, painted onto the floor
  for (const [x, z, run] of [[-16, 0, 7], [-6, 0, 7], [6, 0, 7], [16, 0, 7]] as const) add({ shape: 'shaft', x, y: 5.1, z: z + HZ - 0.3, size: [5.0, 5.0, run, 0.1, 1.4], color: '#FFF1D0', ry: Math.PI });

  // ------------------------------------------------------------------------------------------------ skylight ceiling: steel trusses and glass panes
  box(2 * HX, 0.2, 2 * HZ, '#D8DDE2', 0, WALL_H + 0.1, 0, { group: 'ceiling' });
  for (let i = -5; i <= 5; i += 1) {
    box(0.3, 0.3, 2 * HZ, STEEL, i * 4, WALL_H - 0.15, 0, { group: 'ceiling' });
    for (let j = -2; j <= 2; j += 1) box(3.4, 0.04, 4.6, '#DDEFFF', i * 4 + 2, WALL_H - 0.02, j * 6, { unlit: true, group: 'ceiling' });
  }
  for (let j = -2; j <= 2; j += 1) box(2 * HX, 0.25, 0.25, STEEL, 0, WALL_H - 0.12, j * 6 + 3, { group: 'ceiling' });
  for (const x of [-12, -6, 0, 6, 12]) for (const z of [-8, 0, 8]) { // pendant discs
    cyl(0.01, 0.01, 1.2, '#444444', x, WALL_H - 0.8, z, { group: 'ceiling' });
    cyl(0.45, 0.45, 0.06, '#F8F4EA', x, WALL_H - 1.4, z, { unlit: true, group: 'ceiling' });
  }
  for (const x of [-14, 14]) for (const z of [-4, 4]) { // hanging banners
    box(1.4, 2.4, 0.04, ['#D9688A', '#3E6FB0', '#E8B84A', '#2F6B66'][(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)]!, x, 5.0, z, { group: 'ceiling' });
    box(1.0, 0.4, 0.05, '#FFFFFF', x, 5.5, z, { group: 'ceiling' });
  }

  // ------------------------------------------------------------------------------------------------ the fountain
  {
    const { x, z } = MALL_FOUNTAIN;
    cyl(1.8, 1.8, 0.5, '#E9E5DA', x, 0.25, z);
    torus(1.8, 0.07, GOLD, x, 0.52, z, { rx: Math.PI / 2 });
    cyl(1.62, 1.62, 0.02, '#7FC8E8', x, 0.5, z, { unlit: true }); // water
    cyl(0.5, 0.6, 0.45, '#E9E5DA', x, 0.72, z);
    cyl(0.4, 0.4, 0.02, '#9BD8F0', x, 0.96, z, { unlit: true });
    cyl(0.12, 0.16, 0.9, '#E9E5DA', x, 1.2, z);
    cyl(0.4, 0.2, 0.15, '#E9E5DA', x, 1.7, z);
    cyl(0.32, 0.32, 0.02, '#9BD8F0', x, 1.79, z, { unlit: true });
    cyl(0.04, 0.02, 1.4, '#CFEFFF', x, 2.4, z, { unlit: true });
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      cyl(0.03, 0.015, 0.9, '#CFEFFF', x + Math.sin(a) * 1.0, 1.0, z + Math.cos(a) * 1.0, { unlit: true });
      sph(0.06, '#FFFFFF', x + Math.sin(a) * 1.35, 0.55, z + Math.cos(a) * 1.35, { unlit: true });
    }
    add({ shape: 'glow', x, y: FLOOR_Y + 0.004, z, size: [6, 6, 0.16], color: '#9BD8F0' });
    pad(4.6, 4.6, x, z, 0.2);
    for (let i = 0; i < 8; i += 1) { const a = (i / 8) * Math.PI * 2 + 0.4; sph(0.05, GOLD, x + Math.sin(a) * 1.5, 0.505, z + Math.cos(a) * 1.5); }
  }

  // ------------------------------------------------------------------------------------------------ the shops: facade, awning, display window, plinth with mannequins, shelves, door
  const mannequin = (x: number, z: number, rot: number, c: string, y = 0.12) => {
    const f = frame(x, y, z, rot);
    f.cyl(0.02, 0.03, 0.95, '#444444', 0, 0.48, 0);
    f.cyl(0.17, 0.2, 0.6, c, 0, 1.2, 0);
    f.sph(0.11, '#F2EBDD', 0, 1.62, 0);
    f.box(0.3, 0.55, 0.12, c === '#3E6FB0' ? '#1F3A5A' : '#2A2D3E', 0, 0.55, 0);
  };
  for (const sh of MALL_SHOPS) {
    const st = SHOP_STYLE[sh.id]!;
    const north = sh.z > 0;
    const dir = north ? -1 : 1; // the facade looks towards the centre line
    const faceZ = sh.z + dir * (MALL_SHOP.d / 2); // the front face of the shop block
    const fz = (d: number) => faceZ + dir * d; // d metres in front of the facade
    const rot = north ? 0 : Math.PI; // a person standing in front of the shop looks at the shop: north shops are faced from the south (looking +z)
    box(MALL_SHOP.w, 4.8, MALL_SHOP.d, '#ECE7DC', sh.x, 2.4, sh.z); // the shop block itself
    box(MALL_SHOP.w + 0.2, 0.7, 0.3, st.color, sh.x, 5.15, fz(0.15)); // fascia
    box(MALL_SHOP.w + 0.3, 0.1, 0.4, GOLD, sh.x, 5.55, fz(0.2));
    box(MALL_SHOP.w - 1.0, 0.04, 0.34, '#FFFFFF', sh.x, 4.95, fz(0.3), { unlit: true }); // lit sign strip (its text is a translated sign)
    // the display window: dark frame, lit glass, two window panes either side of the door
    box(MALL_SHOP.w - 0.4, 3.0, 0.1, '#1B1F26', sh.x, 1.7, fz(0.06));
    box(MALL_SHOP.w - 0.8, 2.7, 0.04, st.accent, sh.x - 0.0, 1.7, fz(0.14), { unlit: true });
    for (const dx of [-3.0, -1.5, 1.5, 3.0]) box(0.06, 2.8, 0.08, '#1B1F26', sh.x + dx, 1.7, fz(0.2));
    box(1.6, 2.5, 0.06, '#9ADCF5', sh.x, 1.55, fz(0.22), { unlit: true }); // the door
    box(1.7, 0.1, 0.1, GOLD, sh.x, 2.85, fz(0.22));
    // the display inside: a plinth with three mannequins (clothing / sports), shelves with goods (others)
    box(5.6, 0.12, 0.7, st.color, sh.x, 0.06, fz(0.6));
    const goods = ['#E04A8F', '#3E6FB0', '#E8B84A', '#6B8E5A', '#D9684A', '#7B5AA6'];
    if (sh.id === 'clothing' || sh.id === 'sports') {
      for (let i = 0; i < 4; i += 1) mannequin(sh.x - 2.4 + i * 1.6, fz(0.6), rot + Math.PI, goods[(i * 2 + (sh.id === 'sports' ? 1 : 0)) % 6]!);
      for (const dx of [-1.2, 1.2]) for (let i = 0; i < 5; i += 1) box(0.4, 0.04, 0.35, goods[i % 6]!, sh.x + dx * 2.2, 1.0 + i * 0.35, fz(0.4));
    } else if (sh.id === 'tech') {
      for (let i = 0; i < 4; i += 1) { box(1.2, 0.7, 0.06, '#0C0C10', sh.x - 2.4 + i * 1.6, 1.4, fz(0.5)); box(1.1, 0.6, 0.02, i % 2 ? '#2A4F7A' : '#7A2A5A', sh.x - 2.4 + i * 1.6, 1.4, fz(0.46), { unlit: true }); box(0.08, 0.7, 0.06, '#444444', sh.x - 2.4 + i * 1.6, 0.6, fz(0.5)); }
      for (let i = 0; i < 6; i += 1) box(0.4, 0.25, 0.3, '#2A2A34', sh.x - 2.5 + i * 1.0, 0.25, fz(0.5));
    } else if (sh.id === 'books') {
      for (let r = 0; r < 4; r += 1) { box(5.4, 0.04, 0.4, WOOD, sh.x, 0.6 + r * 0.55, fz(0.4)); for (let i = 0; i < 22; i += 1) box(0.1, 0.3, 0.24, ['#7A1F2E', '#1F3A5A', '#2F5A3A', '#B8955A', '#4A2E1C', '#6A4A8A'][(i + r * 3) % 6]!, sh.x - 2.5 + i * 0.235, 0.77 + r * 0.55, fz(0.4)); }
    } else {
      for (let i = 0; i < 3; i += 1) { box(1.4, 0.8, 0.8, '#F4EFE4', sh.x - 2 + i * 2, 0.5, fz(0.6)); for (let j = 0; j < 3; j += 1) sph(0.16, goods[(i + j) % 6]!, sh.x - 2.4 + i * 2 + j * 0.4, 1.05, fz(0.6)); }
      box(5.6, 0.1, 0.9, WOOD, sh.x, 0.9, fz(1.0)); // the cafe counter in front of the window
      for (let i = 0; i < 8; i += 1) cyl(0.12, 0.1, 0.1, ['#F4F1EA', '#6AA79F', '#E8B84A', '#C0756A'][i % 4]!, sh.x - 2.4 + i * 0.7, 1.0, fz(1.0));
    }
    // awning over the window: striped boxes tilted out from the fascia
    for (let i = 0; i < 8; i += 1) box(MALL_SHOP.w / 8 - 0.02, 0.05, 0.6, i % 2 ? '#FFFFFF' : st.color, sh.x - MALL_SHOP.w / 2 + (i + 0.5) * (MALL_SHOP.w / 8), 3.45, fz(0.4), { rx: dir * -0.25 });
    pad(MALL_SHOP.w - 0.4, 2.2, sh.x, fz(1.3), 0.14);
    add({ shape: 'glow', x: sh.x, y: FLOOR_Y + 0.004, z: fz(2.4), size: [MALL_SHOP.w + 2, 3.2, 0.1], color: WARM });
  }
  // side walls of the corridors between the shops: a directory board, an ATM and restroom doors in the west corridor
  { // west corridor between the clothing shop and the food shop
    box(0.12, 2.2, 1.6, '#1B1F26', -7, 1.1, 14.4);
    box(0.04, 2.0, 1.4, '#2A6AA0', -6.93, 1.1, 14.4, { unlit: true });
    for (let i = 0; i < 6; i += 1) box(0.02, 0.1, 1.1, '#FFFFFF', -6.9, 1.8 - i * 0.28, 14.4, { unlit: true });
    box(1.2, 2.4, 0.5, '#2A2F3A', -6.5, 1.2, 14.3); // two doors (restrooms) and an ATM on the back wall
    box(1.0, 2.0, 0.04, '#9ADCF5', -5.2, 1.0, 14.84, { unlit: true });
    box(1.0, 2.0, 0.04, '#F2A8C0', -8.4, 1.0, 14.84, { unlit: true });
  }

  // ------------------------------------------------------------------------------------------------ the escalator in the north-east corridor
  {
    const e = MALL_ESCALATOR;
    box(e.w, 0.4, e.d, '#2A2F3A', e.x, 0.2, e.z);
    const n = 14;
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      box(e.w - 0.6, 0.06, 0.28, i % 2 ? '#333844' : '#4A505C', e.x, 0.45 + t * 3.4, e.z - 2.0 + t * 4.0);
    }
    for (const sd of [-1, 1]) {
      box(0.1, 0.9, 4.6, '#CFE8F7', e.x + sd * (e.w / 2 - 0.1), 1.8, e.z, { unlit: true, rx: 0.0 });
      box(0.12, 0.08, 4.7, '#1B1F26', e.x + sd * (e.w / 2 - 0.1), 2.3, e.z, { rx: 0.0 });
    }
    box(e.w, 0.4, 0.2, '#C9C2B2', e.x, 3.9, e.z + 2.2);
    pad(e.w + 0.6, e.d + 0.4, e.x, e.z, 0.2);
  }

  // ------------------------------------------------------------------------------------------------ kiosks, planters, info desk, entrance
  for (const [i, [x, z]] of MALL_KIOSKS.entries()) {
    box(2.4, 0.9, 1.2, i ? '#3E6FB0' : '#D9688A', x, 0.45, z);
    box(2.5, 0.05, 1.3, '#F2EBDD', x, 0.925, z);
    for (const [dx, dz] of [[-1.1, -0.5], [1.1, -0.5], [-1.1, 0.5], [1.1, 0.5]] as const) cyl(0.04, 0.04, 1.5, '#444444', x + dx, 1.65, z + dz);
    box(2.7, 0.12, 1.5, i ? '#BFD9F2' : '#FFE3EC', x, 2.45, z);
    for (let j = 0; j < 8; j += 1) sph(0.09, ['#E04A8F', '#E8B84A', '#6B8E5A', '#3E6FB0', '#D9684A', '#FFF1D0'][j % 6]!, x - 0.95 + j * 0.27, 1.02, z + 0.1);
    s.person(x, z + 1.15 * (z > 0 ? 1 : -1), z > 0 ? Math.PI : 0, { body: i ? '#E8B84A' : '#3E6FB0', legs: '#1B1B22', hair: '#2A1A12' });
    s.person(x, z - 0.9, 0, { body: '#D9684A', legs: '#2A2D3E', hair: '#C9A15A' });
    blob(1.9, x, z, 0.24, { stretch: 1.4 });
  }
  for (const [x, z] of MALL_PLANTERS) {
    cyl(0.6, 0.55, 0.55, '#E2D8C4', x, 0.275, z);
    cyl(0.55, 0.55, 0.02, '#3A2A1E', x, 0.56, z);
    cyl(0.08, 0.1, 2.2, '#6B4A2A', x, 1.6, z);
    for (let i = 0; i < 9; i += 1) { const a = rnd() * 6.28; sph(0.5 + rnd() * 0.25, i % 3 ? GREEN : GREEN2, x + Math.cos(a) * 0.45, 2.5 + rnd() * 0.8, z + Math.sin(a) * 0.45); }
    for (let i = 0; i < 6; i += 1) sph(0.18, i % 2 ? GREEN2 : GREEN, x + Math.cos(i) * 0.45, 0.7, z + Math.sin(i) * 0.45);
    blob(1.1, x, z, 0.28);
  }
  { // the information desk with its monitor, a leaflet stand and a clerk
    const i = MALL_INFO;
    box(i.w, 1.05, i.d, '#2F6B66', i.x, 0.525, i.z);
    box(i.w + 0.1, 0.06, i.d + 0.1, '#F2EBDD', i.x, 1.08, i.z);
    box(0.5, 0.36, 0.04, '#15161C', i.x - 0.5, 1.35, i.z + 0.2);
    box(0.5, 0.3, 0.02, '#2A6AA0', i.x - 0.5, 1.36, i.z + 0.17, { unlit: true });
    box(0.5, 0.45, 0.2, '#E8B84A', i.x + 0.7, 1.31, i.z - 0.1);
    cyl(0.12, 0.12, 0.05, GOLD, i.x + 0.1, 1.14, i.z - 0.3);
    s.person(i.x - 0.3, i.z + 0.9, Math.PI, { body: '#2F6B66', legs: '#1B1B22', hair: '#2A1A12' });
    cyl(0.18, 0.18, 0.04, '#F2EBDD', i.x, 1.5, i.z - 0.0, { unlit: true });
    pad(i.w + 0.8, i.d + 1.2, i.x, i.z, 0.2);
  }
  { // the entrance: sliding glass doors in the south wall, a canopy, mat and trolleys
    wallBox('south', 0, 1.5, 0.06, 6.0, 3.0, 0.12, '#1B1F26');
    wallBox('south', 0, 1.5, 0.12, 5.7, 2.8, 0.04, '#9ADCF5', { unlit: true });
    for (const x of [-2.9, -1.0, 1.0, 2.9]) wallBox('south', x, 1.5, 0.15, 0.1, 2.9, 0.08, '#DDDDDD');
    wallBox('south', 0, 3.1, 0.15, 6.0, 0.1, 0.1, GOLD);
    wallBox('south', 0, 3.8, 0.14, 4.0, 0.8, 0.08, '#17120D');
    wallBox('south', 0, 5.6, 0.12, 12, 0.8, 0.1, '#17120D');
    for (const sd of [-1, 1]) {
      s.stanchion(sd * 2.6, -13.0, sd * 2.6, -11.6, 0, GOLD, '#8E1B2B');
      for (let i = 0; i < 4; i += 1) box(0.7, 0.55, 0.9, '#B8C0C8', sd * (8.0 + i * 0.1), 0.6 + i * 0.1, -14.2); // stacked trolleys, simplified
    }
    pad(6, 2.4, 0, -13.6, 0.18);
  }

  // ------------------------------------------------------------------------------------------------ benches facing the fountain; food-court tables and chairs
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised: [] }, seat.x, seat.z);
    if (seat.id.startsWith('b')) {
      const f = frame(seat.x, 0, seat.z, 0);
      for (const lx of [-0.62, 0.62]) { f.box(0.1, 0.4, 0.5, '#333844', lx, 0.2, 0); f.box(0.08, 0.25, 0.08, '#333844', lx, 0.5, -0.27); }
      for (const lx of [-0.45, 0.45]) f.box(0.4, 0.05, 0.5, WOOD, lx, 0.42, 0); // slats either side of the seat board
      f.box(1.5, 0.3, 0.05, WOOD, 0, 0.67, -0.27);
      box(0.5, 0.05, 0.5, '#A87848', seat.x, gy + 0.42, seat.z);
      blob(0.9, seat.x, seat.z, 0.26, { stretch: 1.4 });
    } else {
      cyl(0.2, 0.2, 0.05, '#E8B84A', seat.x, gy + 0.42, seat.z);
      const f = frame(seat.x, 0, seat.z, seat.rot);
      f.cyl(0.03, 0.03, 0.4, '#333844', 0, 0.2, 0);
      f.box(0.36, 0.3, 0.04, '#E8B84A', 0, 0.62, -0.25);
      blob(0.4, seat.x, seat.z, 0.28);
    }
  }
  for (const [x, z] of MALL_TABLES) {
    cyl(0.45, 0.45, 0.04, '#F2EBDD', x, 0.74, z);
    cyl(0.05, 0.05, 0.72, '#333844', x, 0.36, z);
    cyl(0.22, 0.22, 0.03, '#333844', x, 0.03, z);
    cyl(0.1, 0.12, 0.2, '#E8B84A', x, 0.86, z);
    cyl(0.09, 0.09, 0.12, '#F7F3EA', x - 0.2, 0.82, z + 0.1);
    blob(0.8, x, z, 0.2);
  }
  // shoppers: some walking, some standing at the windows and the fountain
  const SH = [['#C9566F', '#2A1A12'], ['#3E6FB0', '#6B4128'], ['#6B8E5A', '#C9A15A'], ['#E8B84A', '#1A1A1A'], ['#7B5AA6', '#2A1A12'], ['#D9684A', '#6B4128'], ['#44A8A0', '#B04A8A'], ['#B0B6C4', '#2A1A12']] as const;
  [[-14, 8.6, 0.2], [-12.5, 8.4, -0.3], [0, 5.4, Math.PI], [3.2, -8, 0.5], [-3, -8.4, -0.4], [-10, -5, 2.0], [12, 8.3, 0.1], [14.4, 8.5, -0.2], [-14, -8.5, Math.PI], [16, -9, 2.8], [-4.5, 1.5, 1.0], [5.2, -2, -2.2], [-17, 2, 0.4], [17, 0, 3.0], [-0.5, -10.5, 0.0], [10, -4, 1.6], [-8, 9, 3.0], [1, 9.2, 0.0]]
    .forEach(([x, z, r], i) => s.person(x!, z!, r!, { body: SH[i % 8]![0], legs: ['#2A2D3E', '#33384A', '#1E2030'][i % 3]!, hair: SH[i % 8]![1] }));
  // shopping bags carried by two of them, a stroller and a couple of potted palms near the walls
  for (const [x, z, c] of [[-13.6, 8.6, '#D9688A'], [11.6, 8.3, '#3E6FB0']] as const) box(0.22, 0.28, 0.12, c, x, 0.5, z);
  k.plant(-20.5, 8, 1.4);
  k.plant(20.5, 8, 1.4);
  k.plant(-20.5, -8, 1.4);
  k.plant(20.5, -8, 1.4);
  k.plant(-9.5, 13.8, 1.2);
  k.plant(9.5, 13.8, 1.2);
  k.plant(-9.5, -13.8, 1.2);
  k.plant(9.5, -13.8, 1.2);

  const signs: DecorSign[] = [
    { id: 'mall-name', x: 0, y: 5.6, z: -HZ + 0.4, within: 40, group: 'south' },
    { id: 'mall-door', x: 0, y: 3.8, z: -HZ + 0.4, within: 30, group: 'south' },
    { id: 'mall-clothing', x: -14, y: 5.15, z: 9.7, within: 26 },
    { id: 'mall-food', x: 0, y: 5.15, z: 9.7, within: 26 },
    { id: 'mall-tech', x: 14, y: 5.15, z: 9.7, within: 26 },
    { id: 'mall-books', x: -14, y: 5.15, z: -9.7, within: 26 },
    { id: 'mall-sports', x: 14, y: 5.15, z: -9.7, within: 26 },
    { id: 'mall-info', x: MALL_INFO.x, y: 1.9, z: MALL_INFO.z, within: 20 },
    { id: 'mall-escalator', x: MALL_ESCALATOR.x, y: 4.4, z: MALL_ESCALATOR.z - 2.3, within: 24 },
    { id: 'mall-fountain', x: 0, y: 3.0, z: 0, within: 18 },
  ];

  return {
    venueId: 'shopping-mall',
    parts: k.parts,
    wallHeight: WALL_H,
    ceilingHeight: WALL_H,
    raised: [],
    seatHeight: 0.46,
    signs,
    palette: { floor: '#E9E4DA', wall: CREAM, fog: '#171A20' },
    fog: { near: 70, far: 140 },
    light: { sky: '#F4F6FF', ground: '#8A8A90', skyIntensity: 1.8, sun: '#FFF1D8', sunIntensity: 0.9 },
  };
}
