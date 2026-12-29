/** The venues drawn small, each on its own ground at 0, 0 with the front towards +z, and the squares they stand on. */
import { dice } from '../engine/terrain.ts';
import { Kit, M, type Solid } from './kit.ts';

const WHITE = '#F8F4EC';
const CREAM = '#EFE4D0';
const GLASS = '#CFE6F2';
const LIT = '#FFD79A';
const DARK = '#363C49';
const STEEL = '#C9CED6';
const WOOD = '#A9784E';
const on = { glow: 1 };
const sign = { glow: 0.8 };
const dim = { glow: 0.55 };

/** A window or a front of glass with its frame and bars, looking along +z (or turned). */
function glass(k: Kit, w: number, h: number, x: number, y: number, z: number, o: { ry?: number; bars?: number; rows?: number; frame?: string; glow?: number; color?: string } = {}): void {
  const { ry = 0, bars = Math.round(w / 1.1), rows = 1, frame = DARK, glow = 0.9, color = LIT } = o;
  k.at(x, y, z, ry).as(M.glass).box(w, h, 0.1, color, 0, 0, 0, { glow });
  k.box(w + 0.16, 0.08, 0.18, frame, 0, h, 0).box(w + 0.16, 0.08, 0.2, frame, 0, -0.08, 0).box(0.08, h, 0.18, frame, -w / 2 - 0.04).box(0.08, h, 0.18, frame, w / 2 + 0.04);
  for (let i = 1; i < bars; i++) k.box(0.05, h, 0.15, frame, -w / 2 + (w * i) / bars);
  for (let i = 1; i < rows; i++) k.box(w, 0.05, 0.15, frame, 0, (h * i) / rows);
  k.up();
}
/** Rows of windows on a front of `w` x `h`, each with its sill. */
function grid(k: Kit, nx: number, ny: number, w: number, h: number, x: number, y: number, z: number, ry = 0, seed = 1, frame = WHITE): void {
  const r = dice(seed * 77);
  k.at(x, y, z, ry);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const px = -w / 2 + ((i + 0.5) * w) / nx, py = (j * h) / ny + (h / ny) * 0.22;
    const ww = (w / nx) * 0.56, hh = (h / ny) * 0.58;
    k.as(M.glass).box(ww, hh, 0.08, LIT, px, py, 0, { glow: r() < 0.6 ? 0.95 : 0.08 }).box(ww + 0.12, 0.06, 0.18, frame, px, py - 0.06, 0.02).box(ww + 0.1, 0.05, 0.12, frame, px, py + hh, 0);
  }
  k.up();
}
/** The rim and the machines of a flat roof. */
function flat(k: Kit, w: number, d: number, x: number, y: number, z: number, c: string, seed = 0): void {
  k.as(M.paving).box(w, 0.12, d, '#BFB9AF', x, y, z);
  for (const s of [-1, 1]) k.box(w + 0.2, 0.36, 0.18, c, x, y, z + (s * d) / 2).box(0.18, 0.36, d + 0.2, c, x + (s * w) / 2, y, z);
  if (seed < 0) return;
  const r = dice(seed + 40);
  for (let i = 0; i < 3; i++) {
    const [px, pz] = [x + (r() - 0.5) * w * 0.7, z + (r() - 0.6) * d * 0.5];
    k.box(0.9, 0.55, 0.7, STEEL, px, y + 0.12, pz).cyl(0.22, 0.22, 0.08, DARK, px, y + 0.67, pz, 8);
  }
}
function awning(k: Kit, w: number, x: number, y: number, z: number, a: string, b: string): void {
  const n = Math.max(3, Math.round(w / 0.7));
  for (let i = 0; i < n; i++) k.box(w / n, 0.07, 1.35, i % 2 ? b : a, x - w / 2 + ((i + 0.5) * w) / n, y, z + 0.55, { rx: 0.32 });
}
function table(k: Kit, x: number, z: number, c: string): void {
  k.cyl(0.04, 0.05, 2, '#EFE8DA', x, 0, z, 6).cone(1.25, 0.55, c, x, 1.75, z, 10).as(M.wood).cyl(0.52, 0.52, 0.07, WOOD, x, 0.72, z, 12);
  for (let i = 0; i < 4; i++) k.as(M.wood).box(0.34, 0.42, 0.34, WOOD, x + Math.cos(i * 1.571 + 0.6) * 0.85, 0, z + Math.sin(i * 1.571 + 0.6) * 0.85);
}
function letter(k: Kit, w: number, x: number, y: number, z: number, c: string, seed: number): void {
  // a name in lights: too small to read, but it looks like one
  const r = dice(seed + 9);
  let at = -w / 2;
  while (at < w / 2 - 0.15) {
    const q = 0.2 + r() * 0.24;
    k.box(q, 0.42 + r() * 0.22, 0.1, c, x + at + q / 2, y, z, on);
    at += q + 0.13;
  }
}

const MODELS: Readonly<Record<string, (k: Kit) => void>> = {
  cafe(k) {
    k.as(M.brick).box(9, 3.1, 6.5, '#C98F6B', 0, 0, -1.8).as(M.plaster).box(9.2, 0.5, 6.7, CREAM, 0, 3.1, -1.8);
    flat(k, 8.9, 6.4, 0, 3.6, -1.8, '#1F6B52', 2);
    glass(k, 4.8, 1.9, 1.3, 0.45, 1.5, { bars: 5, frame: '#1F4F40' });
    k.as(M.wood).box(1.2, 2.2, 0.12, '#1F4F40', -2.9, 0, 1.5).as(M.glass).box(0.75, 1.3, 0.16, LIT, -2.9, 0.65, 1.5, on);
    awning(k, 8.8, 0, 2.65, 1.5, '#1F6B52', WHITE);
    letter(k, 2.6, -2.2, 3.75, 1.65, '#FFE2A8', 1);
    glass(k, 2.2, 1.4, 4.52, 0.8, -1.8, { ry: Math.PI / 2, bars: 3 });
    for (const [x, c] of [[-3.2, '#E2703F'], [0, '#F0B94A'], [3.2, '#E2703F']] as const) table(k, x, 4.7, c);
    // a cup on the roof, steaming
    k.at(2, 3.8, -1.8).cyl(1.35, 1.35, 0.12, WHITE, 0, 0, 0, 20).cyl(1, 0.72, 1.25, WHITE, 0, 0.12, 0, 20).cyl(0.86, 0.86, 0.04, '#6B4226', 0, 1.34, 0, 18).box(0.12, 0.7, 0.5, WHITE, 1.08, 0.45, 0, { rz: -0.1 }).up();
  },
  restaurant(k) {
    k.as(M.plaster).box(8.4, 3, 7, '#E3C9A4', 0, 0, -1.2).as(M.rock).box(8.6, 0.5, 7.2, '#9A9086', 0, 0, -1.2);
    k.as(M.wood).box(8.8, 0.22, 7.4, '#7A4E33', 0, 3, -1.2).as(M.plaster).box(7.2, 2.4, 5, '#F0DFC2', 0, 3.2, -1.8);
    k.as(M.tile).hip(8.6, 2.1, 6.6, '#9C5B45', 0, 5.6, -1.8).as(M.tile).box(8.6, 0.1, 1.6, '#9C5B45', 0, 2.9, 2.6, { rx: 0.35 });
    for (const x of [-3.9, -1.3, 1.3, 3.9]) k.as(M.wood).box(0.18, 2.7, 0.18, '#7A4E33', x, 0, 3.2);
    glass(k, 2, 1.7, -2.6, 0.7, 2.32, { bars: 2, frame: '#7A4E33' });
    glass(k, 2, 1.7, 2.6, 0.7, 2.32, { bars: 2, frame: '#7A4E33' });
    k.as(M.wood).box(1.4, 2.2, 0.14, '#7A4E33', 0, 0.1, 2.32).box(1, 1.4, 0.18, LIT, 0, 0.6, 2.32, on);
    grid(k, 4, 1, 6.6, 1.9, 0, 3.4, 0.72, 0, 3, '#7A4E33');
    k.as(M.brick).box(0.8, 2.6, 0.8, '#A5614B', 2.8, 5.4, -3);
    for (const [x, z] of [[-3, 5], [0, 5.4], [3, 5]] as const) {
      k.cyl(0.7, 0.7, 0.08, WHITE, x, 0.75, z, 14).cyl(0.06, 0.1, 0.75, DARK, x, 0, z, 6).ball(0.07, '#FFD79A', x, 0.92, z, 0, on);
      for (let i = 0; i < 4; i++) k.as(M.wood).box(0.36, 0.46, 0.36, '#7A4E33', x + Math.cos(i * 1.571) * 1.05, 0, z + Math.sin(i * 1.571) * 1.05);
    }
    for (let i = 0; i < 12; i++) k.ball(0.07, '#FFE09A', -4 + i * 0.73, 2.62 - Math.sin(((i % 4) / 3) * Math.PI) * 0.2, 3.25, 0, on);
  },
  'cinema-hall'(k) {
    k.as(M.brick).box(11.4, 5.2, 8, '#8F3B3E', 0, 0, -1.2);
    flat(k, 11.2, 7.8, 0, 5.2, -1.2, '#E3CFA8', 5);
    for (let i = 0; i < 5; i++) k.as(M.plaster).box(0.5, 5.2, 0.4, '#E3CFA8', -5.2 + i * 2.6, 0, 2.85);
    // the screen above the entrance
    k.box(8.6, 3.6, 0.5, DARK, 0, 4.6, 2.9).box(8, 3, 0.52, '#5AA9E8', 0, 4.9, 2.94, on).box(3.6, 3, 0.54, '#F08A4B', -2.2, 4.9, 2.95, on).cone(0.8, 1.6, '#FFFFFF', 2, 6.4, 3.2, 3, { rz: -Math.PI / 2, glow: 1 });
    k.box(10.2, 0.55, 2.4, '#D3A843', 0, 2.75, 3.9).box(10, 0.32, 2.42, '#FFF0C8', 0, 2.86, 3.92, on);
    for (let i = 0; i < 16; i++) k.ball(0.1, '#FFE9B0', -4.9 + i * 0.653, 2.7, 5.1, 0, on);
    glass(k, 7.4, 2.3, 0, 0.1, 3.08, { bars: 8, frame: '#D3A843' });
    k.box(2.2, 0.06, 3.4, '#A8262F', 0, 0.02, 5.4);
    for (const x of [-1.3, 1.3]) for (const z of [4.2, 5.6, 7]) k.cyl(0.05, 0.05, 0.7, '#D3A843', x, 0, z, 6).ball(0.09, '#D3A843', x, 0.75, z, 0);
    for (const x of [-4.6, 4.6]) k.box(1.2, 1.7, 0.1, '#5AA9E8', x, 0.5, 3.12, sign).box(1.36, 1.86, 0.08, '#D3A843', x, 0.42, 3.1);
  },
  'shopping-mall'(k) {
    k.as(M.plaster).box(14, 4.4, 9, WHITE, 0, 0, -1);
    flat(k, 13.8, 8.8, 0, 4.4, -1, '#D9D3C8', 8);
    glass(k, 12.6, 3.2, 0, 0.3, 3.55, { bars: 14, rows: 2, glow: 0.85 });
    // a round hall of glass over the middle
    k.as(M.plaster).cyl(3.1, 3.1, 2.2, '#6C59B8', -1, 4.4, -1, 28).as(M.glass).dome(2.9, '#BFE3F4', -1, 6.6, -1, 24, 7);
    for (let i = 0; i < 8; i++) k.box(0.08, 0.08, 5.9, WHITE, -1, 6.62, -1, { ry: (i * Math.PI) / 8 });
    k.as(M.glass).box(4.6, 5.4, 2.2, GLASS, 3.2, 0, 3.4, dim);
    for (let i = 0; i < 6; i++) k.box(0.07, 5.4, 2.3, DARK, 0.95 + i * 0.9, 0, 3.4);
    k.box(5, 0.24, 2.7, '#6C59B8', 3.2, 5.4, 3.4);
    letter(k, 3.4, 3.2, 5.8, 4.4, '#D7FF3E', 4);
    for (const [x, c] of [[-5.6, '#E2703F'], [-3.6, '#3E8279'], [-1.6, '#BC6F8A']] as const) k.box(1.7, 1.9, 0.08, c, x, 1.7, 3.75, dim).box(1.8, 0.4, 0.6, c, x, 1.15, 3.9);
    for (let i = 0; i < 4; i++) k.as(M.glass).box(2.4, 0.08, 1.1, '#2E4A7A', 4.4, 4.9, -3.6 + i * 1.35, { rx: 0.3 });
  },
  'hotel-lobby'(k) {
    k.as(M.plaster).box(8, 12, 6, '#F1E3CB', 0, 0, -1.4).as(M.rock).box(8.2, 2.6, 6.2, '#B7A894', 0, 0, -1.4);
    for (const y of [2.6, 6.9, 11.2]) k.box(8.5, 0.22, 6.5, '#C79B4B', 0, y, -1.4);
    grid(k, 5, 5, 7.4, 8.3, 0, 2.9, 1.62, 0, 11);
    grid(k, 4, 5, 5.4, 8.3, 4.02, 2.9, -1.4, Math.PI / 2, 12);
    grid(k, 4, 5, 5.4, 8.3, -4.02, 2.9, -1.4, -Math.PI / 2, 13);
    grid(k, 5, 5, 7.4, 8.3, 0, 2.9, -4.42, Math.PI, 14);
    for (let j = 0; j < 4; j++) for (const x of [-2.96, 0, 2.96]) k.box(1.3, 0.09, 0.55, '#E9DCC6', x, 4.4 + j * 1.66, 1.85).box(1.3, 0.34, 0.04, DARK, x, 4.49 + j * 1.66, 2.1);
    flat(k, 7.8, 5.8, 0, 12, -1.4, '#F1E3CB', -1);
    k.as(M.pool).box(3.4, 0.05, 1.8, '#43C3DC', -1.4, 12.2, -0.4).as(M.wood).box(4, 0.08, 2.4, WOOD, -1.4, 12.1, -0.4).as(M.plaster).box(2.4, 1.6, 2, '#F1E3CB', 2.2, 12.1, -2.6);
    letter(k, 3.6, 0, 12.5, 1.6, '#FFD98A', 7);
    glass(k, 5.4, 1.9, 0, 0.2, 1.72, { bars: 6, frame: '#C79B4B' });
    k.box(6, 0.3, 3, '#C79B4B', 0, 2.3, 3.2).box(5.7, 0.06, 2.8, '#FFE6B8', 0, 2.24, 3.2, on);
    for (const x of [-2.6, 2.6]) k.cyl(0.16, 0.2, 2.3, WHITE, x, 0, 4.4, 12);
    k.box(2, 0.05, 3.4, '#A8262F', 0, 0.01, 4.4);
  },
  'game-arcade'(k) {
    k.as(M.plaster).box(10, 4.2, 7, '#3A3560', 0, 0, -1.4);
    flat(k, 9.8, 6.8, 0, 4.2, -1.4, '#D9589A', -1);
    for (const y of [1.0, 3.3]) k.box(10.12, 0.12, 7.12, y > 2 ? '#48D8E8' : '#FF5FA8', 0, y, -1.4, on);
    k.box(3.2, 2.5, 0.2, DARK, 0, 0, 2.12).as(M.glass).box(2.8, 2.2, 0.26, '#FF9CC8', 0, 0, 2.14, on);
    for (const [x, c] of [[-3.5, '#48D8E8'], [3.5, '#F4C04A']] as const) k.box(2.4, 1.8, 0.16, DARK, x, 0.9, 2.12).as(M.glass).box(2.1, 1.5, 0.22, c, x, 1.05, 2.14, on);
    letter(k, 4.4, 0, 3.55, 2.25, '#FFE46A', 12);
    // the joystick on the roof
    k.cyl(1.9, 2.15, 0.8, '#262338', 0, 4.4, -1.4, 24).cyl(0.9, 1.1, 0.3, DARK, 0, 5.2, -1.4, 18).cyl(0.2, 0.2, 2, STEEL, 0.18, 5.4, -1.4, 10, { rz: -0.12 }).ball(0.85, '#E0413F', 0.42, 7.9, -1.4, 2, { glow: 0.25 });
    for (let i = 0; i < 3; i++) k.cyl(0.32, 0.36, 0.2, ['#F4C04A', '#48D8E8', '#7CC46A'][i]!, 1.1 + i * 0.28, 5.2, -0.3 - i * 0.62, 12, sign);
  },
  'wedding-registry-office'(k) {
    k.as(M.plaster).box(9, 3.6, 6.4, '#FBF1EC', 0, 0, -1.3).box(9.6, 0.36, 7, '#EBD3CC', 0, 3.6, -1.3).as(M.plaster).cyl(2.4, 2.4, 0.9, '#FBF1EC', 0, 3.96, -1.3, 24).dome(2.35, '#DDA3AE', 0, 4.86, -1.3, 24, 8).cyl(0.3, 0.36, 0.7, WHITE, 0, 7.1, -1.3, 10).ball(0.28, '#D3A843', 0, 8, -1.3, 1);
    k.as(M.paving).box(8.4, 0.3, 2.6, '#E6DCCB', 0, 0, 3);
    for (let i = 0; i < 6; i++) k.cyl(0.22, 0.27, 3, WHITE, -3.6 + i * 1.44, 0.3, 3.5, 14).box(0.62, 0.14, 0.62, WHITE, -3.6 + i * 1.44, 3.3, 3.5);
    k.as(M.plaster).box(8.6, 0.4, 2.4, '#FBF1EC', 0, 3.42, 3).as(M.plaster).roof(8.8, 1.2, 2.8, '#FBF1EC', 0, 3.82, 2.6);
    for (const x of [-2.7, 2.7]) glass(k, 1.2, 2, x, 0.8, 1.94, { bars: 2, frame: WHITE });
    k.as(M.wood).box(1.8, 2.5, 0.14, '#8A5A3C', 0, 0.3, 1.94);
    for (const s of [-1, 1]) for (const z of [-2.8, -1.3, 0.2]) glass(k, 1, 1.9, s * 4.52, 0.9, z, { ry: (s * Math.PI) / 2, bars: 2, frame: WHITE });
    k.box(1.7, 0.05, 4.4, '#D98CA0', 0, 0.02, 6);
    // an arch of flowers
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI;
      k.as(M.leaf).ball(0.36, ['#F2B6C6', '#FFFFFF', '#E98CA8', '#A6CC7A'][i % 4]!, Math.cos(a) * 1.5, 0.4 + Math.sin(a) * 2.3, 6.4, 1);
    }
    for (const x of [-2.2, 2.2]) for (const z of [5.2, 7.4]) k.as(M.leaf).ball(0.45, x * z > 0 ? '#F2B6C6' : '#FFFFFF', x, 0.45, z, 1);
  },
  courtroom(k) {
    for (let i = 0; i < 4; i++) k.as(M.paving).box(11 - i * 0.5, 0.2, 10 - i * 0.7, '#D8D0C0', 0, i * 0.2, -0.2);
    k.as(M.rock).box(8.8, 4.2, 6.4, '#D9D0BE', 0, 0.8, -1.4).as(M.plaster).box(9.8, 0.6, 9, '#E6DDCB', 0, 5, -0.2);
    for (let i = 0; i < 6; i++) k.cyl(0.34, 0.42, 3.9, '#EFE8D9', -4 + i * 1.6, 0.9, 3.4, 16).box(1, 0.2, 1, '#E6DDCB', -4 + i * 1.6, 4.8, 3.4).box(1, 0.16, 1, '#E6DDCB', -4 + i * 1.6, 0.78, 3.4);
    k.as(M.plaster).roof(9, 1.9, 9.8, '#E6DDCB', 0, 5.6, -0.2, Math.PI / 2).as(M.tile).box(5.2, 0.12, 9.2, '#7E8590', -2.42, 6.42, -0.2, { rz: 0.4 }).as(M.tile).box(5.2, 0.12, 9.2, '#7E8590', 2.42, 6.42, -0.2, { rz: -0.4 });
    k.as(M.wood).box(1.8, 3, 0.16, '#6B4A32', 0, 0.8, 1.84);
    for (const x of [-2.9, 2.9]) glass(k, 1.1, 2, x, 1.5, 1.84, { bars: 2 });
    k.cyl(0.08, 0.1, 1.2, '#C79B4B', 0, 5.9, 4.8, 8).box(1.4, 0.08, 0.08, '#C79B4B', 0, 6.8, 4.8);
    for (const x of [-0.65, 0.65]) k.cone(0.3, 0.3, '#C79B4B', x, 6.4, 4.8, 8);
  },
  stadium(k) {
    k.as(M.plaster).ring(13.2, 10.6, 12.2, 9.8, 5.6, '#EDEAE3', 0, 0, 0, 44).ring(12.2, 9.8, 9, 7.2, 2.6, '#3F659C', 0, 0, 0, 44);
    for (let i = 0; i < 6; i++) k.ring(12.3 - i * 0.55, 9.9 - i * 0.45, 11.7 - i * 0.55, 9.4 - i * 0.45, 5 - i * 0.62, i % 2 ? '#4D79B8' : '#E8EDF3', 0, 0, 0, 44);
    // the roof over the stands, on slanted masts
    k.ring(13.8, 11.1, 10.6, 8.4, 0.22, WHITE, 0, 6.6, 0, 44).ring(10.7, 8.5, 10.5, 8.3, 0.12, '#FFF3D0', 0, 6.56, 0, 44);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * 6.283;
      k.box(0.2, 7.6, 0.2, STEEL, Math.sin(a) * 13.5, 0, Math.cos(a) * 10.9).box(0.12, 0.5, 0.12, ['#E0413F', '#F4C04A', '#3F659C'][i % 3]!, Math.sin(a) * 13.5, 7.6, Math.cos(a) * 10.9);
    }
    k.as(M.grass).box(14.6, 0.14, 9.2, '#5FA548');
    for (let i = 0; i < 6; i++) k.as(M.grass).box(1.15, 0.03, 8.4, '#7CBB58', -5.7 + i * 2.3, 0.14, 0);
    const line = (w: number, d: number, x: number, z: number) => k.box(w, 0.03, d, '#FFFFFF', x, 0.16, z);
    line(0.09, 8.2, 0, 0), line(13.4, 0.09, 0, 4.1), line(13.4, 0.09, 0, -4.1), line(0.09, 8.2, 6.7, 0), line(0.09, 8.2, -6.7, 0);
    for (const s of [-1, 1]) line(0.09, 4.2, s * 4.9, 0), line(1.8, 0.09, s * 5.8, 2.1), line(1.8, 0.09, s * 5.8, -2.1), k.box(0.08, 0.7, 1.7, WHITE, s * 6.8, 0.14, 0);
    for (let i = 0; i < 20; i++) k.box(0.5, 0.03, 0.09, '#FFFFFF', Math.sin(i * 0.314) * 1.35, 0.16, Math.cos(i * 0.314) * 1.35, { ry: i * 0.314 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      k.cyl(0.16, 0.28, 11.6, STEEL, x * 12.4, 0, z * 9.4, 8).at(x * 12.4, 11.2, z * 9.4, Math.atan2(-x, -z)).box(2.4, 1.3, 0.24, DARK);
      for (let i = 0; i < 8; i++) k.box(0.42, 0.42, 0.1, '#FFF6D8', -0.86 + (i % 4) * 0.57, 0.16 + Math.floor(i / 4) * 0.58, 0.14, on);
      k.up();
    }
  },
  'concert-arena'(k) {
    k.as(M.paving).cyl(9.4, 9.6, 0.24, '#CFC7B8', 0, 0, 0.5, 40);
    // a shell of three arches over the stage
    for (const [r, c, y] of [[8, '#5C5398', 0], [7.4, '#7A6DBB', 0], [6.8, '#4A4280', 0]] as const) k.dome(r, c, 0, y + 0.2, -0.4 + (8 - r) * 0.4, 28, 8, true);
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI;
      k.ball(0.13, i % 2 ? '#FFE09A' : '#FF8CC0', Math.cos(a) * 7.95, 0.3 + Math.sin(a) * 7.95, -0.35, 0, on);
    }
    k.as(M.wood).box(11, 0.9, 4.4, '#5B4636', 0, 0.2, 0.6).box(6.8, 3.4, 0.24, DARK, 0, 1.3, -1.4).box(6.3, 2.9, 0.3, '#E8609C', 0, 1.55, -1.4, on).box(2.2, 2.9, 0.34, '#F4B94A', -1.2, 1.55, -1.4, on).box(1.3, 2.9, 0.34, '#5AA9E8', 1.8, 1.55, -1.4, on);
    for (const x of [-4.8, 4.8]) for (let i = 0; i < 4; i++) k.box(1, 0.85, 0.9, '#23262E', x, 1.1 + i * 0.9, 1.6 + i * 0.06);
    for (let i = -2; i < 3; i++) k.cyl(0.1, 0.5, 3.2, ['#8CE4F0', '#FFB4DC', '#FFE6A0'][(i + 2) % 3]!, i * 1.9 + i * 0.12, 2.4, 1.4, 8, { rz: i * 0.13, glow: 0.8 });
    k.cyl(0.03, 0.03, 1.1, STEEL, 0, 1.1, 1.8, 5);
    // rows of seats
    for (let j = 0; j < 4; j++) for (let i = 0; i < 12 + j * 2; i++) {
      const a = Math.PI * (0.16 + (i / (11 + j * 2)) * 0.68), q = 5 + j * 1.05;
      k.at(Math.cos(a) * q, 0.24, 0.8 + Math.sin(a) * q, Math.PI / 2 - a).box(0.42, 0.3, 0.4, '#5C5398').box(0.42, 0.66, 0.09, '#6F65AE', 0, 0, 0.2).up();
    }
  },
  park(k) {
    const r = dice(11);
    k.as(M.grass).box(24, 0.09, 18, '#8DB866');
    for (const [w, d] of [[24, 1.7], [1.7, 18]] as const) k.as(M.paving).box(w, 0.05, d, '#DDD0BA', 0, 0.09, 0);
    k.as(M.paving).cyl(4.4, 4.4, 0.05, '#DDD0BA', 0, 0.1, 0, 28).as(M.paving).cyl(2.7, 2.8, 0.5, '#CFC4B0', 0, 0.1, 0, 24).as(M.pool).cyl(2.4, 2.4, 0.05, '#4CC4DA', 0, 0.56, 0, 24).cyl(0.3, 0.55, 1.1, '#CFC4B0', 0, 0.5, 0, 12).cyl(1.15, 0.4, 0.22, '#CFC4B0', 0, 1.6, 0, 18).as(M.pool).cyl(1.05, 1.05, 0.04, '#4CC4DA', 0, 1.8, 0, 18).as(M.fall).cone(0.35, 1.2, '#E8F8FC', 0, 1.8, 0, 8);
    for (let i = 0; i < 30; i++) {
      const x = r() * 22 - 11, z = r() * 16 - 8;
      if (Math.hypot(x, z) > 5.2 && Math.abs(x) > 1.7 && Math.abs(z) > 1.7) k.tree(x, z, 0.85 + r() * 0.5, i % 3 ? 3 : i % 2 ? 0 : 2, 0.08);
    }
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283;
      if (Math.abs(Math.sin(a * 2)) > 0.42) k.ball(0.17, ['#E45C6E', '#F4C04A', '#FFFFFF', '#B77FE0'][i % 4]!, Math.cos(a) * 4.8, 0.2, Math.sin(a) * 4.8, 0);
    }
    for (const [x, z, ry] of [[-3.6, 1.4, 0.3], [3.6, 1.4, -0.3], [-7.5, -1.4, 0], [7.5, -1.4, 0], [1.4, 6.5, 1.57]] as const) k.at(x, 0.12, z, ry).as(M.wood).box(1.5, 0.1, 0.45, WOOD, 0, 0.34, 0).as(M.wood).box(1.5, 0.4, 0.08, WOOD, 0, 0.44, -0.2).box(0.08, 0.36, 0.4, DARK, -0.6).box(0.08, 0.36, 0.4, DARK, 0.6).up();
    // swings and a slide
    k.at(-8, 0.1, 5.4, 0.2).as(M.sand).cyl(2.1, 2.1, 0.05, '#E3C98F', 0, 0, 0, 18).box(0.08, 1.7, 0.08, '#D8543F', -1, 0, 0).box(0.08, 1.7, 0.08, '#D8543F', 1, 0, 0).box(2.1, 0.08, 0.08, '#D8543F', 0, 1.7, 0);
    for (const x of [-0.45, 0.45]) k.box(0.02, 1.2, 0.02, DARK, x - 0.15, 0.5, 0).box(0.02, 1.2, 0.02, DARK, x + 0.15, 0.5, 0).box(0.36, 0.05, 0.2, '#F4C04A', x, 0.48, 0);
    k.up();
  },
  'park-evening'(k) {
    const r = dice(23);
    k.as(M.grass).box(20, 0.09, 18, '#7FAE62').as(M.sand).cyl(5, 5, 0.06, '#D9C79E', 0, 0.07, -2, 30).as(M.pool).cyl(4.5, 4.5, 0.05, '#3FA3C4', 0, 0.11, -2, 30);
    k.as(M.paving).box(1.5, 0.05, 6, '#DDD0BA', 0, 0.09, 6);
    for (let i = 0; i < 9; i++) k.as(M.wood).box(1.3, 0.1, 0.95, '#8E5E3E', 0, 0.42 + Math.sin((i / 8) * Math.PI) * 0.7, 2 - i, { rx: Math.cos((i / 8) * Math.PI) * -0.25 });
    for (const x of [-0.65, 0.65]) for (let i = 0; i < 9; i++) k.box(0.05, 0.5, 0.05, '#6B432C', x, 0.46 + Math.sin((i / 8) * Math.PI) * 0.7, 2 - i).box(0.06, 0.06, 1.05, '#6B432C', x, 0.94 + Math.sin((i / 8) * Math.PI) * 0.7, 2 - i, { rx: Math.cos((i / 8) * Math.PI) * -0.25 });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * 6.283 + 0.3;
      const [x, z] = [Math.cos(a) * 6.1, Math.sin(a) * 5.7 - 1.8];
      k.cyl(0.05, 0.08, 1.8, DARK, x, 0.08, z, 6).cone(0.3, 0.2, DARK, x, 2.22, z, 8).ball(0.22, '#FFDF98', x, 2.05, z, 1, on);
    }
    for (let i = 0; i < 6; i++) k.as(M.leaf).cyl(0.3, 0.3, 0.02, '#7DBB50', Math.cos(i * 2.1) * 3, 0.17, -2 + Math.sin(i * 2.6) * 2.6, 8);
    k.at(-6.6, 0.09, 5.4).as(M.wood).cyl(1.8, 1.8, 0.24, WOOD, 0, 0, 0, 8);
    for (let i = 0; i < 6; i++) k.cyl(0.07, 0.07, 1.9, WHITE, Math.cos(i * 1.047) * 1.5, 0.24, Math.sin(i * 1.047) * 1.5, 6);
    k.as(M.tile).cone(2.2, 1.1, '#3E8279', 0, 2.1, 0, 8).up();
    for (let i = 0; i < 26; i++) {
      const x = r() * 18 - 9, z = r() * 16 - 8;
      if (Math.hypot(x, z + 2) > 7 && Math.abs(x) > 1.4 && Math.hypot(x + 6.6, z - 5.4) > 2.8) k.tree(x, z, 0.85 + r() * 0.5, i % 3 ? 1 : 0, 0.08);
    }
  },
  beach(k) {
    for (let i = 0; i < 15; i++) {
      const x = (i % 3) * 3.6 - 3, z = Math.floor(i / 3) * 4.2 - 8.6;
      const c = ['#E45C4F', '#F0B94A', '#3FA3C4', WHITE, '#3E8279'][i % 5]!;
      k.cyl(0.05, 0.05, 1.9, WHITE, x, 0, z, 6);
      for (let j = 0; j < 8; j++) k.at(x, 1.62, z, j * 0.785).face(j % 2 ? WHITE : c, [0, 0.55, 0], [-0.55, 0, 1.33], [0.55, 0, 1.33]).face(j % 2 ? WHITE : c, [0, 0.55, 0], [0.55, 0, 1.33], [-0.55, 0, 1.33]).up();
      for (const s of [-0.75, 0.75]) k.as(M.wood).box(0.55, 0.2, 1.5, WOOD, x + s, 0.1, z + 0.2).box(0.5, 0.08, 1.4, WHITE, x + s, 0.3, z + 0.2).box(0.5, 0.08, 0.6, WHITE, x + s, 0.42, z - 0.62, { rx: 0.5 });
    }
    for (const z of [-11, -4, 4, 11]) k.tree(-7, z, 1.35, 4);
    // the bar and the lifeguard's tower
    k.as(M.wood).box(3.4, 1, 2.6, '#C79A68', -5.4, 0, 7).as(M.wood).hip(4.6, 1.5, 3.8, '#D9B878', -5.4, 2.5, 7);
    for (const x of [-7, -3.8]) for (const z of [5.8, 8.2]) k.as(M.wood).box(0.14, 2.5, 0.14, WOOD, x, 0, z);
    for (let i = 0; i < 4; i++) k.cyl(0.18, 0.18, 0.65, '#E45C4F', -6.4 + i * 0.7, 0, 8.7, 8).ball(0.1, '#FFE09A', -6.4 + i * 0.7, 2.4, 8.4, 0, on);
    for (const x of [5, 6.6]) for (const z of [-1, 0.6]) k.as(M.wood).box(0.13, 2.2, 0.13, WHITE, x, 0, z);
    k.as(M.wood).box(2.2, 0.14, 2.2, WHITE, 5.8, 2.1, -0.2).as(M.wood).box(1.6, 1.3, 1.4, '#E45C4F', 5.8, 2.24, -0.4).box(1.3, 0.6, 1.46, WHITE, 5.8, 2.7, -0.4).as(M.wood).box(2.2, 0.1, 2, WHITE, 5.8, 3.6, -0.3, { rx: 0.12 });
    k.box(0.05, 0.6, 7, WHITE, 1.6, 1.2, 12.6).cyl(0.06, 0.06, 1.9, DARK, 1.6, 0, 9.1, 6).cyl(0.06, 0.06, 1.9, DARK, 1.6, 0, 16.1, 6);
  },
  festival(k) {
    k.as(M.paving).box(18.6, 0.13, 18.6, '#D3C7B2', 0, 0, 0.6);
    // a big top with stripes, a small one and the wheel
    for (const [x, z, r, h, a] of [[-5, 1.4, 3.3, 3, '#D8543F'], [1.6, 5.4, 2.1, 2.1, '#F0B94A']] as const) {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const [p, q] = [(i / n) * 6.283, ((i + 1) / n) * 6.283];
        const c = i % 2 ? WHITE : a;
        const at = (t: number, rr: number, y: number) => [x + Math.sin(t) * rr, y, z + Math.cos(t) * rr];
        k.face(c, at(p, r, 0), at(q, r, 0), at(q, r, 1.7)).face(c, at(p, r, 0), at(q, r, 1.7), at(p, r, 1.7)).face(c, at(p, r * 1.12, 1.62), at(q, r * 1.12, 1.62), at(q, 0.12, 1.7 + h)).face(c, at(p, r * 1.12, 1.62), at(q, 0.12, 1.7 + h), at(p, 0.12, 1.7 + h));
      }
      k.cyl(0.04, 0.04, 1.2, STEEL, x, 1.7 + h, z, 5).box(0.7, 0.36, 0.04, '#D7FF3E', x + 0.36, 2.45 + h, z).box(r * 0.5, 1.3, 0.1, '#3A2A26', x, 0, z + r * 0.99);
    }
    k.as(M.wood).box(4.4, 0.6, 3, '#5B4636', 5, 0, -2.4);
    for (const z of [-2.75, -2.05]) k.wheel(4.7, 0.09, WHITE, 5, 6.2, z, 32).wheel(3.4, 0.05, WHITE, 5, 6.2, z, 28);
    k.cyl(0.42, 0.42, 1.2, '#D8543F', 5, 5.6, -2.4, 12, { rx: Math.PI / 2 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      for (const z of [-2.75, -2.05]) k.box(0.07, 4.7, 0.05, STEEL, 5 + Math.cos(a) * 2.35, 6.2 + Math.sin(a) * 2.35 - 2.35, z, { rz: a - Math.PI / 2 });
      const [x, y] = [5 + Math.cos(a) * 4.7, 6.2 + Math.sin(a) * 4.7];
      const c = ['#E0613F', '#7CC46A', '#3FA3C4', '#BC6F8A', '#F0B94A', '#5C5398'][i % 6]!;
      k.box(0.95, 0.42, 0.9, c, x, y - 0.95, -2.4).box(0.95, 0.1, 0.9, c, x, y - 0.05, -2.4).box(0.06, 0.6, 0.06, STEEL, x, y - 0.6, -2.4).ball(0.12, '#FFE09A', x, y, -1.95, 0, on);
    }
    for (const s of [-1, 1]) for (const z of [-3, -1.8]) k.box(0.22, 6.7, 0.18, STEEL, 5 + s * 1.05, -0.1, z, { rz: s * 0.32 });
    for (let i = 0; i < 4; i++) k.as(M.wood).box(1.5, 1.1, 1.1, WOOD, -4.6 + i * 2.4, 0, 8.4), awning(k, 1.7, -4.6 + i * 2.4, 1.8, 8.1, ['#D8543F', '#3FA3C4', '#F0B94A', '#3E8279'][i]!, WHITE);
    for (let i = 0; i < 22; i++) k.ball(0.09, ['#FFE09A', '#FF9C8A', '#9CE4F0'][i % 3]!, -8 + i * 0.75, 3.4 - Math.sin(((i % 7) / 6) * Math.PI) * 0.5, 7.2, 0, on);
  },
  nightclub(k) {
    k.as(M.plaster).box(10, 4.6, 7.4, '#2B2B3A', 0, 0, -1.4).as(M.plaster).box(6.4, 1.8, 5, '#363649', -1, 4.6, -1.8);
    flat(k, 6.2, 4.8, -1, 6.4, -1.8, '#D05CB8', -1);
    for (const [y, c] of [[0.5, '#D05CB8'], [2.9, '#7D6BE8'], [4.4, '#D05CB8']] as const) k.box(10.12, 0.1, 7.52, c, 0, y, -1.4, on);
    k.box(3.6, 2.8, 0.5, '#1E1E29', 0, 0, 2.5).as(M.glass).box(2.6, 2.3, 0.56, '#F08CDC', 0, 0, 2.52, on).box(4.4, 0.2, 2, '#1E1E29', 0, 2.8, 3.2).box(4.2, 0.08, 1.9, '#F0A8E4', 0, 2.74, 3.2, on);
    letter(k, 3.4, 0, 3.15, 4.1, '#8CF0F4', 21);
    for (const x of [-3.7, 3.7]) for (let i = 0; i < 5; i++) k.box(0.24, 2.2 - Math.abs(i - 2) * 0.5, 0.1, i % 2 ? '#8CF0F4' : '#F08CDC', x - 0.8 + i * 0.4, 0.9 + Math.abs(i - 2) * 0.25, 2.34, on);
    // the mirror ball
    k.cyl(0.08, 0.08, 1, STEEL, -1, 6.5, -1.8, 6).as(M.glass).ball(1.45, '#E8E4F4', -1, 8.4, -1.8, 2, { glow: 0.35 });
    for (let i = 0; i < 26; i++) {
      const [a, e] = [i * 2.4, Math.asin(1 - (2 * (i + 0.5)) / 26)];
      k.box(0.26, 0.26, 0.08, ['#F08CDC', '#8CF0F4', '#FFE6A0'][i % 3]!, -1 + Math.sin(a) * Math.cos(e) * 1.44, 8.27 + Math.sin(e) * 1.44, -1.8 + Math.cos(a) * Math.cos(e) * 1.44, { ry: a, glow: 0.8 });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.cyl(0.05, 0.05, 0.75, '#C79B4B', s * 1.3, 0, 3.8 + i * 1.1, 6).ball(0.08, '#C79B4B', s * 1.3, 0.8, 3.8 + i * 1.1, 0);
    k.box(2, 0.05, 4, '#7E2050', 0, 0.02, 5.6);
  },
};

export const hasModel = (id: string): boolean => id in MODELS;
/** Some venues bring their own ground. */
const OWN_GROUND = new Set(['park', 'park-evening', 'beach', 'stadium', 'concert-arena', 'festival']);

/** The square before a venue: paving with a border, trees in tubs, benches and beds of flowers. */
function square(k: Kit): void {
  k.as(M.paving).box(18.6, 0.13, 17.6, '#BFB5A4').as(M.paving).box(17.8, 0.16, 16.8, '#DCD3C3');
  for (const x of [-8, 8]) {
    for (const z of [-7.2, -2.4, 2.6, 7.2]) {
      k.as(M.plaster).box(1.15, 0.42, 1.15, '#C9BFAF', x, 0.16, z).as(M.grass).box(0.95, 0.44, 0.95, '#7FAE5C', x, 0.16, z);
      k.tree(x, z, 0.72, z === 2.6 ? 2 : 0, 0.5);
    }
    for (const z of [0, 5]) k.at(x, 0.16, z, Math.PI / 2).as(M.wood).box(1.5, 0.09, 0.44, WOOD, 0, 0.32, 0).box(0.08, 0.32, 0.4, DARK, -0.55).box(0.08, 0.32, 0.4, DARK, 0.55).up();
  }
  for (const s of [-1, 1]) {
    k.as(M.plaster).box(3.6, 0.3, 0.9, '#C9BFAF', s * 4.6, 0.16, 7.7).as(M.grass).box(3.4, 0.32, 0.7, '#7FAE5C', s * 4.6, 0.16, 7.7);
    for (let i = 0; i < 12; i++) k.ball(0.14, ['#E45C6E', '#F4C04A', '#FFFFFF', '#B77FE0'][i % 4]!, s * 4.6 - 1.5 + (i % 6) * 0.6, 0.56, 7.55 + Math.floor(i / 6) * 0.3, 0);
  }
}
const made = new Map<string, Solid>();
/** A venue with its square, ready to be put on the map. */
export function venueSolid(id: string): Solid {
  let s = made.get(id);
  if (!s) {
    const k = new Kit();
    const own = OWN_GROUND.has(id);
    if (!own) square(k);
    k.at(0, own ? 0.02 : 0.15, 0, 0, id === 'concert-arena' ? 0.84 : 1);
    MODELS[id]?.(k);
    k.up();
    made.set(id, (s = k.solid()));
  }
  return s;
}
/** The venue alone, for tests. */
export function drawVenue(k: Kit, id: string): void {
  MODELS[id]?.(k);
}
