import { dice } from '../engine/terrain.ts';
import type { Kit } from './kit.ts';

/** The 15 venues drawn small, each on its own ground at 0, 0 with the front towards +z. */
const GLASS = '#A9DDFF';
const LIT = '#FFE9A8';
const on = { glow: 1 };
const sign = { glow: 0.7 };

const MODELS: Readonly<Record<string, (k: Kit) => void>> = {
  cafe(k) {
    k.box(9, 3, 6.5, '#FFF1DC', 0, 0, -1.5).box(9.4, 0.5, 7, '#0E7A56', 0, 3, -1.5);
    for (let i = 0; i < 6; i++) k.box(1.5, 0.12, 1.6, i % 2 ? '#FFFFFF' : '#0E9A6A', -3.75 + i * 1.5, 2.3, 2.4);
    k.box(5, 1.5, 0.1, GLASS, 1, 0.5, 1.8, on).box(1.2, 2, 0.1, '#7A4A2B', -3, 0, 1.8);
    for (const x of [-3, 0, 3]) k.cyl(0.05, 0.05, 1.7, '#FFFFFF', x, 0, 5, 5).cone(1.25, 0.6, x ? '#FF7F4F' : '#FFC93A', x, 1.6, 5, 8).cyl(0.6, 0.6, 0.1, '#8A5A44', x, 0.7, 5, 8);
    k.cyl(0.9, 0.7, 1.2, '#FFFFFF', 0, 3.5, -1.5, 12).cyl(0.75, 0.75, 0.06, '#7A4A2B', 0, 4.68, -1.5, 12);
  },
  restaurant(k) {
    k.box(8, 2.8, 7, '#E8654A', 0, 0, -1).box(7, 2.4, 5, '#FFE3C8', 0, 2.8, -1.6).roof(7.8, 2, 6, '#A3241C', 0, 5.2, -1.6);
    for (let i = -1; i < 2; i++) k.box(1.3, 1.3, 0.1, LIT, i * 2.2, 0.8, 2.55, on).box(1, 1.1, 0.1, LIT, i * 2.2, 3.5, 0.95, on);
    for (const x of [-3, 3]) k.tree(x, 4.6, 0.7);
    k.cyl(0.8, 0.8, 0.1, '#FFFFFF', 0, 0.8, 4.6, 10);
  },
  'cinema-hall'(k) {
    k.box(11, 5, 8, '#8E1F4B', 0, 0, -1).box(11.4, 0.6, 8.4, '#5E1032', 0, 5, -1).box(8, 3.2, 0.3, '#FFFFFF', 0, 5.6, 2.4).box(7.4, 2.6, 0.32, '#4AA2FF', 0, 5.9, 2.45, on);
    k.cyl(0.9, 0.9, 0.2, '#FFFFFF', 0, 7.1, 2.7, 3, { rx: Math.PI / 2, rz: -Math.PI / 2, glow: 1 });
    k.box(9, 0.5, 2, '#FFC93A', 0, 2.6, 3.7, sign);
    for (let i = 0; i < 4; i++) k.box(1.4, 2, 0.1, LIT, -3 + i * 2, 0.2, 3.05, on);
  },
  'shopping-mall'(k) {
    k.box(14, 4, 9, '#F4F1FF', 0, 0, -0.5).box(12, 2.6, 0.1, GLASS, 0, 0.6, 4.05, on).box(9, 2.6, 6, '#7A4DFF', -1, 4, -1);
    for (let i = 0; i < 4; i++) k.box(3.6, 0.5, 1.5, '#A9DDFF', 4.4, 4 + Math.sin(((i + 0.5) / 4) * Math.PI) * 0.9, -2.8 + i * 1.6, sign);
    k.box(3, 1, 0.2, '#D7FF3E', -1, 5, 2.1, on);
  },
  'hotel-lobby'(k) {
    k.box(8, 10, 6, '#FFF6E8', 0, 0, -1).box(8.6, 0.6, 6.6, '#C9932B', 0, 10, -1).box(4, 1.4, 3, '#C9932B', 0, 10.6, -1);
    for (let y = 0; y < 4; y++) for (let x = -1; x < 2; x++) k.box(1.4, 1.2, 0.1, (x + y) % 3 ? '#8CC7F0' : LIT, x * 2.4, 2.6 + y * 1.9, 2.05, (x + y) % 3 ? undefined : on);
    k.box(5, 0.4, 2.4, '#C9932B', 0, 2, 3);
    for (const x of [-2, 2]) k.cyl(0.18, 0.18, 2, '#FFFFFF', x, 0, 3.9, 8);
  },
  'game-arcade'(k) {
    k.box(10, 4, 7, '#3A1D96', 0, 0, -1).box(10.4, 0.4, 7.4, '#FF4FA3', 0, 4, -1, on).box(9, 0.25, 0.2, '#35F0FF', 0, 3, 2.6, on);
    k.box(3, 2, 0.1, '#FF62AC', 0, 0, 2.55, on).box(2, 1.6, 0.1, '#35F0FF', -3.2, 0.7, 2.55, on).box(2, 1.6, 0.1, '#FFC93A', 3.2, 0.7, 2.55, on);
    k.cyl(1.8, 2, 0.7, '#14092E', 0, 4.4, -1, 12).cyl(0.22, 0.22, 2, '#FFFFFF', 0, 5, -1, 8).ball(0.85, '#FF3B4E', 0, 7.4, -1, 1, sign);
  },
  'wedding-registry-office'(k) {
    k.box(9, 3.4, 6.5, '#FFF4F7', 0, 0, -1).box(9.6, 0.4, 7.1, '#FFD0DF', 0, 3.4, -1).dome(2.2, '#FF9CC2', 0, 3.8, -1).ball(0.35, '#FFC93A', 0, 6.2, -1);
    for (let i = 0; i < 4; i++) k.cyl(0.25, 0.25, 3.2, '#FFFFFF', -3 + i * 2, 0, 3, 8);
    for (const x of [-2, 2]) k.box(1, 1.6, 0.1, LIT, x, 0.8, 2.3, on);
    k.box(7.4, 0.4, 1.8, '#FFD0DF', 0, 3.2, 2.9).box(2, 0.08, 5, '#FF6FA5', 0, 0.05, 5);
    for (const x of [-2, 2]) k.ball(0.6, '#FF9CC2', x, 0.6, 5.5);
  },
  courtroom(k) {
    k.box(10, 0.6, 9, '#E4DCEB').box(8.6, 4, 6, '#F2ECF7', 0, 0.6, -1).box(9.4, 0.4, 8.2, '#CFC2DE', 0, 4.4, -0.2);
    for (let i = 0; i < 5; i++) k.cyl(0.32, 0.32, 3.8, '#FFFFFF', -3.6 + i * 1.8, 0.6, 3, 8);
    k.box(1.6, 2.4, 0.1, '#7A4A2B', 0, 0.6, 2.05);
    for (const x of [-2.6, 2.6]) k.box(1.1, 1.6, 0.1, LIT, x, 1.4, 2.05, on);
    k.roof(8.2, 2, 9.4, '#B9A6D3', 0, 4.8, -0.2, Math.PI / 2);
  },
  stadium(k) {
    k.ring(13, 10.4, 11.2, 9, 6, '#F4F1FF').ring(11.5, 9.2, 9.7, 7.8, 4, '#2C6BE8').ring(9.9, 7.9, 8.2, 6.6, 2.2, '#6CA4FF').ring(13.6, 10.9, 11, 8.8, 0.5, '#FFFFFF', 0, 6);
    k.box(14, 0.14, 8.6, '#3FBF5A');
    for (let i = 0; i < 4; i++) k.box(1.7, 0.03, 8.6, '#58D673', -5.2 + i * 3.45, 0.14, 0);
    k.box(0.12, 0.04, 8.6, '#FFFFFF', 0, 0.16, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.18, 0.25, 10, '#FFFFFF', x * 11.5, 0, z * 8.5, 6).box(2, 1.1, 0.3, '#FFF3B8', x * 11.5, 9.6, z * 8.5, { ry: x * z > 0 ? 0.7 : -0.7, glow: 1 });
  },
  'concert-arena'(k) {
    k.dome(8, '#5A3BE0', 0, 0, 0, 14, 6, true).box(12, 1, 5, '#231447', 0, 0, 1.4).box(6, 3, 0.3, '#FF62AC', 0, 1.6, -0.4, sign).box(5.4, 2.4, 0.32, '#FFC93A', 0, 1.9, -0.3, on);
    for (const x of [-5.2, 5.2]) k.box(1.2, 4.2, 1.2, '#14092E', x, 1, 2.5);
    for (let i = -2; i < 3; i++) k.cone(0.45, 3, i % 2 ? '#35F0FF' : '#FF9CEB', i * 2, 3.4, 2, 6, { rx: 0.3, rz: i * 0.16, glow: 1 });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) k.box(0.5, 0.9, 0.4, ['#FF7F4F', '#D7FF3E', '#4AA2FF', '#FFFFFF'][(i + r * 2) % 4]!, -4.4 + i * 1.1, 0, 5.6 + r * 1.3);
  },
  park(k) {
    const r = dice(11);
    k.box(24, 0.08, 18, '#A4E596').cyl(2.6, 2.6, 0.5, '#E7E0F2', 0, 0, 0, 14).cyl(2.2, 2.2, 0.08, '#4FC3F5', 0, 0.48, 0, 14).cyl(0.3, 0.5, 1.6, '#FFFFFF', 0, 0, 0, 8);
    k.box(24, 0.06, 1.8, '#F3E7D8', 0, 0.06, 0).box(1.8, 0.06, 18, '#F3E7D8', 0, 0.06, 0);
    for (let i = 0; i < 26; i++) {
      const x = r() * 22 - 11;
      const z = r() * 16 - 8;
      if (Math.abs(x) > 2 && Math.abs(z) > 2) k.tree(x, z, 0.9 + r() * 0.6, i % 3 ? 3 : 0);
    }
    for (const x of [-4.5, 4.5]) k.box(1.8, 0.5, 0.6, '#8A5A44', x, 0, 1.6);
  },
  'park-evening'(k) {
    const r = dice(23);
    k.box(20, 0.08, 18, '#5FBF93').cyl(4.4, 4.4, 0.1, '#3A7BE0', 0, 0.04, -2, 16).box(1.2, 0.3, 9, '#8A5A44', 0, 0.3, -2);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28;
      const x = Math.cos(a) * 6.4;
      const z = Math.sin(a) * 6 - 1;
      k.cyl(0.07, 0.07, 1.8, '#2B1C57', x, 0, z, 5).ball(0.38, '#FFE27A', x, 2, z, 1, on);
    }
    for (let i = 0; i < 20; i++) {
      const x = r() * 18 - 9;
      const z = r() * 16 - 8;
      if (Math.hypot(x, z + 2) > 7) k.tree(x, z, 1 + r() * 0.5, 1);
    }
  },
  beach(k) {
    for (let i = 0; i < 12; i++) {
      const x = (i % 3) * 4 - 4;
      const z = Math.floor(i / 3) * 5 - 8;
      k.cyl(0.07, 0.07, 1.8, '#FFFFFF', x, 0, z, 5).cone(1.5, 0.8, ['#FF5C6A', '#FFC93A', '#35BFFA', '#FFFFFF'][i % 4]!, x, 1.6, z, 8).box(0.8, 0.3, 1.8, '#FFFFFF', x + 1.4, 0.1, z);
    }
    for (const z of [-11, 0, 11]) {
      k.cyl(0.16, 0.3, 3.4, '#A56A45', -7, 0, z, 6);
      for (let j = 0; j < 6; j++) k.at(-7, 3.4, z, j * 1.05).box(0.55, 0.12, 2.2, '#3FB27F', 0, -0.2, 1, { rx: 0.45 }).up();
    }
    k.box(3, 2, 2.4, '#FFFFFF', -5, 0, 6).roof(3.6, 1.2, 3, '#0B9AC9', -5, 2, 6).box(1.6, 0.8, 0.1, LIT, -5, 0.8, 7.22, on);
  },
  festival(k) {
    for (const [x, z, c, r] of [[-5, 2, '#FF5C6A', 3], [1, 5, '#FFC93A', 2.4]] as const) k.cyl(r, r, 1.8, '#FFFFFF', x, 0, z, 10).cone(r * 1.25, 2.4, c, x, 1.8, z, 10).cyl(0.04, 0.04, 1, '#FFFFFF', x, 4, z, 5).box(0.7, 0.35, 0.05, '#D7FF3E', x + 0.35, 4.6, z);
    k.box(3.6, 0.6, 3, '#4B2BA3', 5, 0, -2).wheel(4.6, 0.2, '#FFFFFF', 5, 6, -2).ball(0.6, '#FF62AC', 5, 6, -2, 1, on);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      k.box(0.1, 4.6, 0.1, '#E1D8F8', 5 + Math.cos(a) * 2.3, 6 + Math.sin(a) * 2.3 - 2.3, -2, { rz: a - Math.PI / 2 });
      k.box(1, 0.9, 1, ['#FF7F4F', '#D7FF3E', '#35BFFA', '#FF9CC2', '#FFC93A'][i % 5]!, 5 + Math.cos(a) * 4.6, 5.3 + Math.sin(a) * 4.6, -2, { glow: 0.5 });
    }
    for (const x of [3.6, 6.4]) k.box(0.25, 6.4, 0.25, '#E1D8F8', x, -0.2, -1.4, { rz: x > 5 ? 0.24 : -0.24 });
  },
  nightclub(k) {
    k.box(10, 4.6, 7.5, '#1A0E3D', 0, 0, -0.8).box(10.3, 0.3, 7.8, '#FF3BD4', 0, 4.6, -0.8, on).box(10.3, 0.3, 7.8, '#8A5BFF', 0, 2.6, -0.8, on).box(3, 2.4, 0.1, '#FF3BD4', 0, 0, 3, on);
    k.ball(1.5, '#E9E2FF', 0, 6.4, -0.8, 1, sign).cyl(0.12, 0.12, 0.6, '#FFFFFF', 0, 4.6, -0.8, 6);
    for (const x of [-3.6, 3.6]) k.box(0.3, 3, 0.12, '#35F0FF', x, 0.6, 3, on);
  },
};

export const hasModel = (id: string): boolean => id in MODELS;
export function drawVenue(k: Kit, id: string): void {
  MODELS[id]?.(k);
}
