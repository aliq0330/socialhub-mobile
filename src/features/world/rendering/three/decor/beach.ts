import { BEACH_BAR, BEACH_HUTS, BEACH_LOUNGERS, BEACH_NET, BEACH_PIER, BEACH_PLATFORMS, BEACH_SEA_MIN_Z, BEACH_TOWER } from '../../../engine/layouts/beach.ts';
import type { WorldLayout } from '../../../engine/types.ts';

import { createKit, FLOOR_Y } from './kit.ts';
import { BLOOM, createNatureKit } from './naturekit.ts';
import { createStageKit } from './stagekit.ts';
import { crownShadow, postShadow, unitSun, type SunDir } from './sun.ts';
import { groundHeight, type DecorSign, type VenueAtmosphere, type VenueDecor } from './types.ts';

/**
 * The beach, dressed: 50 m by 36 m of sand with the sea along the north edge (drawn by the atmosphere shaders: waves, foam, glitter, out to the horizon; three sailing boats
 * and swimmers on it) and a pier you can walk out on, wet sand at the water line (also a shader), five sun loungers with parasols facing the sea, the beach bar with a thatched roof and three stools, a volleyball court with a net, a lifeguard tower,
 * a beached rowing boat, a sandcastle, three beach huts on a wooden boardwalk along the south edge, palms, rocks and about a dozen beachgoers.
 * The sky is open: no ceiling, no walls; a sky dome with the sun and drifting clouds, and gulls (see `atmosphere`). Palms, beach grass and flags move in the wind.
 * Light is painted (unlit bulbs, glows, and shadows thrown away from `BEACH_SUN`): no shadow maps, no point lights. Engine coordinates; the loungers and stools come from the layout.
 */

/** Where the sun stands over the beach (unit vector towards it, engine coordinates): high in the north-east, over the sea. The light and the painted shadows use it. */
export const BEACH_SUN: SunDir = unitSun([0.4, 0.75, 0.55]);

/** The sky, the sea, the gulls and the sand of the beach (drawn by `rendering/three/atmosphere.ts`). */
export const BEACH_ATMOSPHERE: VenueAtmosphere = {
  sun: BEACH_SUN,
  sky: { horizon: '#D6EFFB', middle: '#86CDF2', zenith: '#4A93DC' },
  sea: { shoreZ: BEACH_SEA_MIN_Z, shallow: '#9ADFE4', mid: '#43B0D5', deep: '#1B67A6' },
  gulls: [
    { x: -6, z: 26, y: 9, r: 5, speed: 0.38 },
    { x: 8, z: 30, y: 12, r: 7, speed: -0.3 },
    { x: 16, z: 22, y: 8, r: 4, speed: 0.45 },
    { x: -16, z: 32, y: 13, r: 8, speed: -0.26 },
    { x: 2, z: 38, y: 11, r: 6, speed: 0.33 },
    { x: -22, z: 24, y: 7.5, r: 4.5, speed: -0.4 },
    { x: 22, z: 34, y: 10, r: 6, speed: 0.3 },
  ],
  sand: { color: '#EBD9A8', wet: '#BFA36F' },
};

const HX = 25;
const HZ = 18;
const SAND = '#EBD9A8';
const WOOD = '#9A6B3E';
const WOOD2 = '#B8864F';
const PAL = ['#E04A8F', '#2F8FD9', '#F2C063', '#3AA88A', '#D9684A', '#7B5AA6'] as const;

export function buildBeachDecor(layout: Pick<WorldLayout, 'seats'>): VenueDecor {
  const k = createKit(HX, HZ, 97);
  const { add, box, cyl, sph, torus, disc, blob, pad, frame, rnd } = k;
  const s = createStageKit(k);
  const n = createNatureKit(k);
  const rr = (a: number, b: number) => a + (b - a) * rnd();
  const sunBlob = (b: { x: number; z: number; r: number; stretch: number; ry: number }, a: number) => blob(b.r, b.x, b.z, a, { stretch: b.stretch, ry: b.ry });
  /** A cloth flag on the pole at (x, z), its top edge at `top`: five strips that ripple in the wind, blowing inland (towards -z). */
  const flag = (x: number, top: number, z: number, len: number, h: number, color: string) => {
    for (let i = 0; i < 5; i += 1) box(0.02, h, len / 5 + 0.004, color, x, top - h / 2, z - (i + 0.5) * (len / 5), { sway: { x, y: top, z, kind: 'flag' } });
  };

  // ------------------------------------------------------------------------------------------------ the sea, its foam and the wet sand are shaders (BEACH_ATMOSPHERE); a warm light on the shore
  add({ shape: 'glow', x: 0, y: FLOOR_Y + 0.004, z: 7, size: [44, 6, 0.1], color: '#FFF1D0' });
  add({ shape: 'glow', x: -14, y: FLOOR_Y + 0.004, z: -6, size: [14, 12, 0.07], color: '#FFF1D0' });
  add({ shape: 'glow', x: 14, y: FLOOR_Y + 0.004, z: -6, size: [14, 12, 0.07], color: '#FFF1D0' });

  // ------------------------------------------------------------------------------------------------ the pier: planks, piles, rails, lamps, a moored boat
  {
    const P = BEACH_PIER;
    const len = P.maxZ - P.minZ;
    for (let i = 0; i < 14; i += 1) box(2.4, 0.04, len / 14 - 0.02, i % 2 ? WOOD : WOOD2, 0, P.height - 0.02, P.minZ + (i + 0.5) * (len / 14)); // planks (top 0.14)
    for (const sd of [-1, 1]) {
      box(0.1, 0.1, len, '#6B4128', sd * 1.15, 0.2, (P.minZ + P.maxZ) / 2);
      for (let z = P.minZ + 0.5; z <= P.maxZ - 0.3; z += 1.6) { cyl(0.07, 0.07, 1.2, '#6B4128', sd * 1.15, 0.7, z); }
      box(0.1, 0.07, len, '#6B4128', sd * 1.15, 1.25, (P.minZ + P.maxZ) / 2);
    }
    for (let z = P.minZ + 1.5; z <= P.maxZ - 0.5; z += 3.2) { n.lampPost(-1.15, z, 2.6, false); sph(0.12, '#FFF1D0', -1.15, 2.8, z, { unlit: true }); }
    box(4.0, 0.04, 1.0, WOOD2, 0, 0.1, P.maxZ - 0.5); // the T head of the pier (decor over the water, outside the walkable strip)
    const f = frame(3.0, 0.02, 15.6, 0.3); // a small boat moored at the pier
    f.box(1.0, 0.3, 2.6, '#F2EBDD', 0, 0.15, 0); f.box(1.0, 0.1, 0.8, '#D9402B', 0, 0.32, 1.3); f.cyl(0.03, 0.03, 1.8, '#444444', 0, 1.0, 0.2); f.box(0.02, 1.5, 1.0, '#FFFFFF', 0, 1.1, -0.4);
    for (let i = 0; i < 3; i += 1) { // three sailing boats on the horizon
      const x = -16 + i * 14; const z = 16.8 + (i % 2) * 0.6;
      box(1.6, 0.22, 0.5, ['#F2EBDD', '#D9402B', '#3E6FB0'][i]!, x, 0.14, z); cyl(0.02, 0.02, 2.0, '#555555', x, 1.1, z);
      box(0.04, 1.6, 1.0, '#FFFFFF', x, 1.1, z + 0.35); box(0.04, 1.0, 0.8, ['#F2C063', '#FFFFFF', '#D9402B'][i]!, x, 0.9, z - 0.7);
    }
    for (const [x, z] of [[-8, 11.6], [-5.5, 12.2], [7, 11.8], [9.5, 12.6], [-14, 13], [15, 12]] as const) { sph(0.11, '#E0AC86', x, 0.05, z); sph(0.115, '#2A1A12', x, 0.08, z - 0.02); box(0.34, 0.03, 0.2, '#C9566F', x, 0.03, z + 0.2, { ry: x }); } // swimmers
  }

  // ------------------------------------------------------------------------------------------------ the boardwalk and the three beach huts
  {
    for (let i = 0; i < 6; i += 1) box(2 * HX, 0.02, 0.58, i % 2 ? WOOD : WOOD2, 0, 0.01, -HZ + 0.3 + i * 0.6 + 0.0); // planks along x (top 0.02)
    box(2 * HX, 0.1, 0.12, '#6B4128', 0, 0.05, -HZ + 3.7); // the curb to the sand (top 0.1)
    for (const [i, x] of BEACH_HUTS.entries()) {
      const c = ['#F29AB5', '#5CC8B8', '#F2C063'][i]!;
      box(3, 2.2, 2, c, x, 1.1, -16.6);
      for (let j = 0; j < 6; j += 1) box(0.04, 2.16, 2.02, '#FFFFFF', x - 1.25 + j * 0.5, 1.1, -16.6); // white stripes
      box(3.4, 0.14, 2.4, '#8A5B38', x, 2.3, -16.6, { rx: 0.12 }); // roof
      box(3.4, 0.14, 0.06, '#8A5B38', x, 2.42, -15.9);
      box(0.8, 1.6, 0.06, '#FFF3D0', x - 0.7, 0.9, -15.59);
      box(0.9, 0.7, 0.06, '#2E8FC0', x + 0.6, 1.3, -15.59, { unlit: true });
      box(1.0, 0.12, 0.35, '#FFFFFF', x + 0.6, 0.85, -15.5);
      cyl(0.04, 0.04, 0.3, '#C9A24A', x - 0.35, 0.9, -15.55);
      for (let j = 0; j < 3; j += 1) sph(0.09, BLOOM[(j + i) % 6]!, x + 0.2 + j * 0.2, 0.95, -15.45);
      pad(3.6, 2.4, x, -16.4, 0.2);
    }
    for (const x of [-3.5, 3.5, -10.5, 10.5]) { n.lampPost(x, -14.6, 3.0, false); }
    for (let x = -22; x <= 22; x += 4.4) { box(0.06, 1.0, 0.06, '#6B4128', x, 0.5, -HZ + 0.3); box(4.4, 0.06, 0.06, '#6B4128', x + 2.2, 0.95, -HZ + 0.3); } // the rail at the back
  }

  // ------------------------------------------------------------------------------------------------ the beach bar
  {
    const b = BEACH_BAR;
    box(b.w, 2.3, b.d, '#C8903E', b.x, 1.15, b.z);
    for (let i = 0; i < 10; i += 1) box(0.06, 2.26, b.d + 0.02, '#9A6B3E', b.x - b.w / 2 + 0.3 + i * 0.6, 1.15, b.z);
    // thatched roof: three tilted layers of straw
    box(b.w + 1.6, 0.18, b.d + 1.6, '#C9A85A', b.x, 2.5, b.z, { rx: 0 });
    box(b.w + 1.0, 0.18, b.d + 1.0, '#D4B468', b.x, 2.75, b.z);
    box(b.w + 0.4, 0.18, b.d + 0.4, '#C9A85A', b.x, 3.0, b.z);
    box(b.w - 0.4, 0.3, b.d - 0.6, '#B8964A', b.x, 3.25, b.z);
    for (let i = 0; i < 14; i += 1) box(0.06, 0.4, 0.06, '#B8964A', b.x - b.w / 2 - 0.7 + i * 0.55, 2.35, b.z + b.d / 2 + 0.8); // straw fringe
    // the serving counter on the north side, bottles, a menu board and string lights
    box(b.w + 0.4, 1.0, 0.6, '#8A5B38', b.x, 0.5, b.z + b.d / 2 + 0.5);
    box(b.w + 0.6, 0.06, 0.8, '#E8D9B8', b.x, 1.03, b.z + b.d / 2 + 0.5);
    for (let i = 0; i < 10; i += 1) s.bottle(b.x - 2.4 + i * 0.5, 2.0 + (i % 2) * 0.0, b.z + b.d / 2 + 0.05, ['#2E8FC0', '#E04A8F', '#F2C063', '#3AA88A', '#D9684A'][i % 5]!);
    box(0.06, 0.3, 4.6, '#6B4128', b.x, 1.9, b.z + b.d / 2 + 0.04, { ry: Math.PI / 2 });
    box(1.4, 0.9, 0.06, '#17120D', b.x + 2.0, 1.4, b.z + b.d / 2 + 0.06);
    k.fairy(b.x - 3.4, 2.4, b.z + b.d / 2 + 0.9, b.x + 3.4, 2.4, b.z + b.d / 2 + 0.9, 16, 0.25, 'static');
    for (const [i, id] of ['k1', 'k2', 'k3'].entries()) { // stools
      const st = layout.seats.find((q) => q.id === id)!;
      cyl(0.03, 0.03, 0.4, '#2E3440', st.x, 0.2, st.z);
      cyl(0.2, 0.2, 0.03, '#2E3440', st.x, 0.02, st.z);
      cyl(0.2, 0.2, 0.05, PAL[i]!, st.x, 0.42, st.z); // the seat board
      blob(0.4, st.x, st.z, 0.28);
    }
    s.person(b.x + 0.5, b.z + b.d / 2 + 1.1, 0, { body: '#F2C063', legs: '#2A2D3E', hair: '#2A1A12' });
    s.person(b.x - 1.0, b.z + b.d / 2 + 1.1, 0.2, { body: '#E04A8F', legs: '#2A2D3E', hair: '#C9A15A' });
    for (const [x, z] of [[-14.2, -9.6], [-21.8, -9.6]] as const) { cyl(0.04, 0.04, 2.0, '#6B4128', x, 1.0, z); sph(0.1, '#FFB020', x, 2.1, z, { unlit: true }); } // tiki torches
    for (const [i, x] of [-22, -21.4, -20.8].entries()) { box(0.5, 2.0, 0.08, PAL[i + 1]!, x, 1.05, b.z - 1.9); box(0.12, 0.3, 0.1, '#FFFFFF', x, 1.5, b.z - 1.9); } // surfboards leaning on the back wall
    pad(b.w + 2.4, b.d + 3, b.x, b.z + 0.4, 0.2);
  }

  // ------------------------------------------------------------------------------------------------ loungers and parasols
  {
    for (const [i, x] of BEACH_LOUNGERS.entries()) {
      const c = PAL[i % PAL.length]!;
      const f = frame(x, 0, -2, 0);
      f.box(0.7, 0.05, 0.9, c, 0, 0.3, 0.72); // the foot part, in front of the seat board (top 0.325)
      f.box(0.7, 0.05, 0.75, c, 0, 0.6, -0.5, { rx: -0.9 }); // the back rest, tilted behind
      for (const lx of [-0.34, 0.34]) { f.box(0.05, 0.3, 0.05, '#2E3440', lx, 0.15, 1.1); f.box(0.05, 0.3, 0.05, '#2E3440', lx, 0.15, -0.25); }
      f.box(0.48, 0.02, 0.9, '#FFFFFF', 0, 0.337, 0.72); // a white towel on the foot part
      blob(1.0, x, -2, 0.22, { stretch: 1.6 });
    }
    for (const [i, x] of [-9.5, 0.5, 8.0].entries()) { // parasols between the loungers
      const z = -2.9;
      cyl(0.03, 0.03, 2.4, '#F2EBDD', x, 1.2, z);
      for (let j = 0; j < 8; j += 1) { const a = (j / 8) * Math.PI * 2; box(0.7, 0.03, 1.1, j % 2 ? '#FFFFFF' : PAL[i]!, x + Math.sin(a) * 0.55, 2.35, z + Math.cos(a) * 0.55, { ry: a, rx: -0.35 }); }
      sph(0.06, '#C9A24A', x, 2.6, z);
      sunBlob(crownShadow(BEACH_SUN, x, z, 1.35, 2.35), 0.34);
      sunBlob(postShadow(BEACH_SUN, x, z, 0.05, 2.2), 0.22);
    }
    // bags, a cooler, flip-flops and a beach ball
    box(0.6, 0.4, 0.4, '#2F8FD9', -9.0, 0.2, -3.4); box(0.62, 0.05, 0.42, '#FFFFFF', -9.0, 0.43, -3.4);
    box(0.4, 0.3, 0.2, '#E04A8F', 4.6, 0.15, -3.0); box(0.2, 0.012, 0.08, '#F2C063', 1.8, 0.012, -1.5, { ry: 0.3 }); box(0.2, 0.012, 0.08, '#F2C063', 2.1, 0.012, -1.4, { ry: 0.2 });
    sph(0.22, '#FFFFFF', 5.6, 0.22, -4.6); box(0.02, 0.02, 0.44, '#D9402B', 5.6, 0.22, -4.6, { rx: 0 });
  }

  // ------------------------------------------------------------------------------------------------ volleyball court and net
  {
    const x = BEACH_NET.x;
    const z0 = BEACH_NET.z - BEACH_NET.len / 2;
    const z1 = BEACH_NET.z + BEACH_NET.len / 2;
    for (const [cx, cz, w, d] of [[x, z0 - 0.0, 9.0, 0.08], [x, z1, 9.0, 0.08], [x - 4.5, BEACH_NET.z, 0.08, BEACH_NET.len], [x + 4.5, BEACH_NET.z, 0.08, BEACH_NET.len]] as const) box(w, 0.012, d, '#FFFFFF', cx, 0.006, cz); // court lines (top 0.012)
    for (const z of [z0, z1]) { cyl(0.05, 0.05, 2.5, '#C8C8D0', x, 1.25, z); sph(0.06, '#C8C8D0', x, 2.55, z); }
    box(0.04, 0.08, BEACH_NET.len, '#FFFFFF', x, 2.4, BEACH_NET.z);
    box(0.04, 0.05, BEACH_NET.len, '#F2F2F5', x, 1.55, BEACH_NET.z);
    for (let i = 0; i <= 19; i += 1) box(0.02, 0.9, 0.02, '#E0E0E8', x, 1.98, z0 + 0.25 + i * ((BEACH_NET.len - 0.5) / 19));
    for (const y of [1.7, 1.95, 2.2]) box(0.02, 0.02, BEACH_NET.len, '#E0E0E8', x, y, BEACH_NET.z);
    sph(0.12, '#F2F2F5', x - 2.5, 1.0, BEACH_NET.z - 1.0); // the ball in the air
    s.person(x - 3.4, BEACH_NET.z + 1.2, -Math.PI / 2, { body: '#E04A8F', legs: '#2F8FD9', hair: '#2A1A12', arms: true });
    s.person(x + 3.2, BEACH_NET.z - 1.4, Math.PI / 2, { body: '#3AA88A', legs: '#F2C063', hair: '#C9A15A' });
    s.person(x - 3.0, BEACH_NET.z - 2.2, -Math.PI / 2, { body: '#F2C063', legs: '#D9402B', hair: '#6B4128' });
    s.person(x + 3.0, BEACH_NET.z + 2.0, Math.PI / 2, { body: '#7B5AA6', legs: '#2A2D3E', hair: '#B04A8A' });
    box(1.4, 0.7, 0.1, '#17120D', x - 5.6, 1.6, z0 + 0.4); cyl(0.04, 0.04, 1.2, '#6B4128', x - 5.6, 0.6, z0 + 0.4); // score board on a post
  }

  // ------------------------------------------------------------------------------------------------ lifeguard tower, beached boat, sandcastle, rocks, palms, shells
  {
    const t = BEACH_TOWER;
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]] as const) cyl(0.07, 0.07, 2.4, '#F2EBDD', t.x + dx, 1.2, t.z + dz);
    box(1.8, 0.1, 1.8, WOOD2, t.x, 2.4, t.z);
    box(1.6, 1.2, 1.6, '#FFFFFF', t.x, 3.1, t.z);
    for (const dz of [-0.81, 0.81]) box(1.2, 0.5, 0.04, '#9ADCF5', t.x, 3.3, t.z + dz, { unlit: true });
    box(1.4, 0.08, 1.8, '#D9402B', t.x, 3.8, t.z); box(1.9, 0.08, 1.6, '#D9402B', t.x, 3.85, t.z, { rz: 0.0 });
    cyl(0.025, 0.025, 1.6, '#444444', t.x + 0.8, 4.5, t.z - 0.8); flag(t.x + 0.8, 5.28, t.z - 0.8, 0.7, 0.42, '#D9402B'); // the flag, blown inland by the sea breeze
    for (let i = 0; i < 8; i += 1) box(0.7, 0.04, 0.08, WOOD2, t.x - 1.0, 0.25 + i * 0.28, t.z - 0.3, { ry: 0 });
    box(0.7, 0.7, 0.06, '#FFFFFF', t.x, 3.35, t.z - 0.85); // rescue buoy
    pad(2.6, 2.6, t.x, t.z, 0.14);
    sunBlob(crownShadow(BEACH_SUN, t.x, t.z, 1.2, 3.6), 0.34);
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, 0.6]] as const) sunBlob(postShadow(BEACH_SUN, t.x + dx, t.z + dz, 0.08, 2.4), 0.16);
    const bt = frame(-6, 0, 6.5, 0.08); // the rowing boat, drawn up on the sand
    bt.box(1.2, 0.5, 3.4, '#3E6FB0', 0, 0.3, 0); bt.box(1.0, 0.05, 3.0, '#E8D9B8', 0, 0.56, 0); bt.box(1.24, 0.06, 3.4, '#F2EBDD', 0, 0.55, 0);
    bt.box(0.9, 0.06, 0.3, '#8A5B38', 0, 0.62, 0.3); bt.box(0.06, 0.06, 1.8, '#6B4128', 0.7, 0.8, -0.2);
    pad(5, 3.2, -6, 6.5, 0.18);
    // sandcastle with four towers, a gate and flags
    const cx = 5; const cz = 5;
    box(1.6, 0.4, 1.6, '#E0C88A', cx, 0.2, cz); box(0.4, 0.3, 0.1, '#6B5A3A', cx, 0.15, cz - 0.82);
    for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]] as const) { cyl(0.22, 0.26, 0.7, '#E0C88A', cx + dx, 0.35, cz + dz); cyl(0.02, 0.2, 0.25, '#D4B974', cx + dx, 0.82, cz + dz); }
    cyl(0.01, 0.01, 0.4, '#444444', cx, 0.6, cz); flag(cx, 0.8, cz, 0.18, 0.1, '#D9402B');
    s.person(cx + 1.6, cz - 0.4, -Math.PI / 2, { body: '#F2C063', legs: '#2F8FD9', hair: '#2A1A12', sit: true });
    for (let i = 0; i < 12; i += 1) sph(0.5 + rnd() * 0.5, i % 2 ? '#8A8272' : '#A09A8A', 22.6 + rr(-1.4, 1.4), 0.4 + rnd() * 0.5, 9 + rr(-1.4, 1.4)); // rock pile
    for (const [x, z] of [[-21, 7], [19, -13], [-23, -3], [23, -6], [-22.6, 11], [24, 2.5]] as const) n.palm(x, z, rr(3.4, 4.4), true, { sun: BEACH_SUN, sway: true });
    for (const [x, z] of [[-20, -6], [22, -10], [-23, 4], [-15, 9]] as const) { for (let j = 0; j < 7; j += 1) cyl(0.012, 0.03, 0.5 + rnd() * 0.3, '#7A9A4A', x + rr(-0.3, 0.3), 0.3, z + rr(-0.3, 0.3), { sway: { x, y: 0, z, kind: 'grass' } }); } // beach grass, in the wind
    for (let i = 0; i < 18; i += 1) sph(0.04, ['#F2C063', '#E04A8F', '#FFFFFF', '#D9684A'][i % 4]!, rr(-23, 23), 0.025, rr(-12, 8.5)); // shells
    for (const [x, z] of [[-3, 8], [11, 8.4]] as const) { box(0.26, 0.02, 0.07, '#D9402B', x, 0.02, z, { ry: 0.4 }); box(0.26, 0.02, 0.07, '#D9402B', x, 0.02, z, { ry: 1.45 }); } // starfish
    for (const [x, z, a] of [[-9, 9.4, 0.3], [6, 9.8, -0.5]] as const) { const f = frame(x, 0, z, a); f.box(0.22, 0.08, 0.16, '#D9402B', 0, 0.06, 0); f.box(0.1, 0.03, 0.03, '#D9402B', 0.17, 0.08, 0.05); f.box(0.1, 0.03, 0.03, '#D9402B', -0.17, 0.08, 0.05); } // crabs
    for (const [x, z, a] of [[-8, 5.4, 0.2], [2, 8, 0.8], [15, 8.2, -0.4], [-16, 8, 0.1]] as const) { const f = frame(x, 0, z, a); f.box(0.2, 0.1, 0.26, '#FFFFFF', 0, 0.18, 0); f.box(0.5, 0.03, 0.12, '#FFFFFF', 0, 0.22, 0, { ry: 0.0 }); f.box(0.04, 0.04, 0.1, '#E8B84A', 0, 0.18, 0.18); } // seagulls
  }
  // beachgoers: sunbathers on towels, walkers along the shore, a family at the water
  for (const [x, z, c] of [[-14.5, 2.6, '#E04A8F'], [10.5, 3.2, '#3AA88A'], [17, -9, '#F2C063'], [-4, -9.5, '#7B5AA6']] as const) { // sunbathers
    box(1.0, 0.012, 1.9, c, x, 0.012, z, { ry: 0.3 }); // towel (top 0.018)
    const f = frame(x, 0.018, z, 0.3);
    f.box(0.4, 0.14, 0.9, '#E0AC86', 0, 0.07, 0.0); f.sph(0.11, '#E0AC86', 0, 0.12, 0.55); f.box(0.4, 0.15, 0.3, c === '#E04A8F' ? '#FFFFFF' : '#2F8FD9', 0, 0.12, -0.1);
  }
  [[-2, 7.2, 0.3, '#E04A8F'], [2.4, 6.4, -1.0, '#3E6FB0'], [12, 6, 2.0, '#F2C063'], [-17, 2, 1.0, '#3AA88A'], [-6, -6, 3.0, '#D9684A'], [4, -8, -2.0, '#7B5AA6'], [18, -5, 0.5, '#44A8A0'], [-12, -14, 0.0, '#B0B6C4'], [8, -13, 3.0, '#C9566F']]
    .forEach(([x, z, r, c], i) => s.person(x as number, z as number, r as number, { body: c as string, legs: ['#2A2D3E', '#33384A', '#F2C063', '#2F8FD9'][i % 4]!, hair: ['#2A1A12', '#6B4128', '#C9A15A', '#1A1A1A'][i % 4]! }));
  for (const [x, z] of [[-9.5, -2.9], [0.5, -2.9], [8, -2.9]] as const) blob(0.6, x, z, 0.1);
  for (const seat of layout.seats) {
    const gy = groundHeight({ raised: BEACH_PLATFORMS }, seat.x, seat.z);
    if (seat.id.startsWith('t')) box(0.5, 0.05, 0.5, '#FFFFFF', seat.x, gy + 0.42, seat.z);
    if (seat.id.startsWith('t')) blob(0.45, seat.x, seat.z, 0.3, { y: gy + FLOOR_Y });
  }

  const signs: DecorSign[] = [
    { id: 'beach-bar', x: BEACH_BAR.x, y: 3.7, z: BEACH_BAR.z + BEACH_BAR.d / 2 + 0.2, within: 28 },
    { id: 'beach-pier', x: 0, y: 3.2, z: BEACH_SEA_MIN_Z + 0.2, within: 24 },
    { id: 'beach-volley', x: BEACH_NET.x, y: 3.2, z: BEACH_NET.z, within: 20 },
    { id: 'beach-lifeguard', x: BEACH_TOWER.x, y: 4.4, z: BEACH_TOWER.z, within: 22 },
    { id: 'beach-rental', x: 0, y: 2.9, z: -15.5, within: 24 },
    { id: 'beach-boardwalk', x: 14, y: 1.8, z: -HZ + 3.7, within: 20 },
  ];

  return {
    venueId: 'beach',
    parts: k.parts,
    wallHeight: 10,
    ceilingHeight: null,
    raised: BEACH_PLATFORMS,
    seatHeight: 0.46,
    signs,
    palette: { floor: SAND, wall: '#3E8A4A', fog: BEACH_ATMOSPHERE.sky.horizon, sky: BEACH_ATMOSPHERE.sky.horizon },
    fog: { near: 34, far: 96 },
    light: { sky: '#EAF6FF', ground: '#E3C690', skyIntensity: 1.6, sun: '#FFE4B0', sunIntensity: 1.7 },
    atmosphere: BEACH_ATMOSPHERE,
  };
}
