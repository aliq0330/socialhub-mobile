/**
 * The old town around the venues: attached houses with tiled roofs, shutters and awnings along the edges of a block, cobbles and a fountain in the middle. It is scenery (nobody
 * lives there, no sign ever stands on it), made of large and small pieces so that from afar only walls and roofs are drawn. Pure numbers.
 */
import { dice } from '../engine/terrain.ts';
import { Kit, M } from './kit.ts';

const WALLS = ['#F1E8D8', '#F5EFE4', '#EBD6B6', '#E3C29A', '#EFE0CB', '#D8B28C', '#E4D5C1', '#D6A48A', '#CBD2CD', '#F2ECE0'] as const;
const ROOFS = ['#B0664C', '#A65C45', '#BC7452', '#9A5642', '#AD6F55'] as const;
const SHUTTERS = ['#3F647D', '#4A7261', '#80929A', '#74503C', '#466076', '#8E9C82', '#648597'] as const;
const AWNINGS = ['#B1443A', '#D9CDB8', '#3C7263', '#CC9C4A', '#40627F', '#C4755A'] as const;
const TRIM = '#EFE6D6';
const LIT = '#FFD39A';
/** Height of a floor. */
const FLOOR = 1.28;

type Dice = () => number;
const of = <T>(r: Dice, l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length]!;

function windowOn(k: Kit, x: number, y: number, z: number, w: number, h: number, shutter: string | null, glow: number): void {
  k.pane(w + 0.12, h + 0.12, TRIM, x, y - 0.06, z + 0.02).as(M.glass).pane(w, h, LIT, x, y, z + 0.035, glow);
  if (shutter) for (const s of [-1, 1]) k.as(M.wood).pane(w * 0.5, h + 0.04, shutter, x + s * w * 0.8, y - 0.02, z + 0.045);
}
export function awning(k: Kit, w: number, y: number, z: number, out: number, drop: number, a: string, b: string): void {
  const n = Math.max(4, Math.round(w / 0.42));
  for (let i = 0; i < n; i++) {
    const [p, q, c] = [-w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n, i % 2 ? a : b];
    k.sheet(c, [p, y - drop, z + out], [q, y - drop, z + out], [q, y, z], [p, y, z]).sheet(c, [p, y - drop - 0.14, z + out], [q, y - drop - 0.14, z + out], [q, y - drop, z + out], [p, y - drop, z + out]);
  }
}
/** A town house, its front towards +z, the middle of its foot at 0. `ends`: windows on its two sides too. */
function house(k: Kit, w: number, d: number, floors: number, r: Dice, shop: string | null, ends: boolean): void {
  const h = floors * FLOOR + 0.15;
  const stone = r() < 0.2;
  const wall = stone ? '#D3C2A4' : of(r, WALLS);
  const shutter = r() < 0.85 ? of(r, SHUTTERS) : null;
  k.as(stone ? M.rock : M.plaster).box(w, h + 0.3, d, wall, 0, -0.3, 0).box(w + 0.12, 0.13, d + 0.14, TRIM, 0, h - 0.1, 0);
  k.as(M.rock).pane(w, 0.4, '#C9B695', 0, 0, d / 2 + 0.015);
  for (let side = 0; side < (ends ? 4 : 2); side++) {
    const wide = side < 2 ? w : d, z = (side < 2 ? d : w) / 2;
    const n = Math.max(1, Math.round(wide / 1.2));
    k.at(0, 0, 0, [0, Math.PI, Math.PI / 2, -Math.PI / 2][side]!);
    for (let f = 0; f < floors; f++) {
      const y = f * FLOOR + 0.45;
      if (!f && !side && shop) {
        k.pane(wide * 0.92, 1.06, '#4E3E32', 0, 0.02, z + 0.02).as(M.glass).pane(wide * 0.84, 0.9, LIT, 0, 0.1, z + 0.035, 0.9);
        awning(k, wide * 0.92, 1.34, z + 0.03, 0.8, 0.34, shop, '#F1EADD');
        continue;
      }
      const door = n % 2 ? 0 : -wide / n / 2;
      if (!f && !side) k.pane(0.72, 1.2, TRIM, door, 0, z + 0.02).as(M.wood).pane(0.54, 1.1, shutter ?? '#6B4A34', door, 0, z + 0.04);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * (wide / n);
        if (!f && !side && Math.abs(x - door) < 0.3) continue;
        const glow = r() < 0.45 ? 0.9 : 0.04;
        if (f && !side && r() < 0.3) {
          windowOn(k, x, y - 0.28, z, 0.46, 0.98, shutter, glow);
          k.box(0.95, 0.07, 0.5, TRIM, x, y - 0.38, z + 0.25).box(0.95, 0.03, 0.03, '#2B2E34', x, y + 0.04, z + 0.48);
          for (let b = 0; b < 7; b++) k.pane(0.025, 0.36, '#2B2E34', x - 0.45 + b * 0.15, y - 0.31, z + 0.48);
          if (r() < 0.6) k.as(M.leaf).box(0.75, 0.16, 0.14, of(r, ['#C2456F', '#D0604A', '#DE9AB2']), x, y - 0.1, z + 0.54);
        } else windowOn(k, x, y, z, 0.42, 0.66, shutter, glow);
      }
    }
    k.up();
  }
  const kind = r(), roof = of(r, ROOFS);
  if (kind < 0.72) {
    if (kind < 0.5) {
      const rise = 0.23 * d;
      k.as(M.plaster).roof(w, rise, d, wall, 0, h, 0);
      // the tiles lie over the walls on all sides
      for (const s of [1, -1]) k.as(M.tile).sheet(roof, [s * (-w / 2 - 0.05), h - 0.04, s * (d / 2 + 0.24)], [s * (w / 2 + 0.05), h - 0.04, s * (d / 2 + 0.24)], [s * (w / 2 + 0.05), h + rise + 0.08, 0], [s * (-w / 2 - 0.05), h + rise + 0.08, 0]);
    } else k.as(M.tile).hip(w + 0.3, 0.24 * Math.min(w, d) + 0.1, d + 0.4, roof, 0, h, 0);
    k.as(M.plaster).box(0.34, 1.1, 0.34, wall, w * 0.28, h + 0.1, -d * 0.18).as(M.tile).box(0.44, 0.09, 0.44, roof, w * 0.28, h + 1.2, -d * 0.18);
    return;
  }
  // a flat roof one can sit on
  k.as(M.paving).box(w - 0.1, 0.05, d - 0.1, '#C6A78C', 0, h, 0);
  for (const s of [-1, 1]) k.as(M.plaster).box(w, 0.4, 0.12, wall, 0, h, s * (d / 2 - 0.06)).as(M.plaster).box(0.12, 0.4, d, wall, s * (w / 2 - 0.06), h, 0);
  if (r() < 0.6) {
    for (const x of [-0.42, 0.22]) for (const z of [-0.24, 0.24]) k.as(M.wood).box(0.07, 0.95, 0.07, '#8A6A4C', x * w, h, z * d);
    k.as(M.leaf).box(w * 0.66, 0.14, d * 0.5, '#68893F', -w * 0.1, h + 0.95, 0);
  }
  k.box(0.5, 0.42, 0.42, '#DDE0E2', w * 0.3, h, -d * 0.32);
}
/** Attached houses along a line of length `long`, their fronts towards +z of the turned frame. */
function row(k: Kit, x: number, z: number, ry: number, long: number, d: number, floors: readonly [number, number], shops: number, r: Dice): void {
  if (long < 2) return;
  k.at(x, 0, z, ry);
  const all: [number, number][] = [];
  for (let at = -long / 2; at < long / 2 - 0.1; ) {
    let w = Math.min(2.6 + r() * 1.4, long / 2 - at);
    if (long / 2 - at - w < 2.2) w = long / 2 - at;
    all.push([at + w / 2, w]);
    at += w;
  }
  all.forEach(([at, w], i) => {
    k.at(at, 0, (r() - 0.5) * 0.22);
    house(k, w - 0.02, d, floors[0] + Math.floor(r() * (floors[1] - floors[0] + 1)), r, r() < shops ? of(r, AWNINGS) : null, i === 0 || i === all.length - 1);
    k.up();
  });
  k.up();
}

export function fountain(k: Kit): void {
  k.as(M.paving).cyl(2.3, 2.35, 0.42, '#D6C6A6', 0, 0, 0, 24).as(M.pool).cyl(2.02, 2.02, 0.03, '#4FB4C0', 0, 0.42, 0, 24).as(M.paving).cyl(0.22, 0.32, 1.25, '#D6C6A6', 0, 0, 0, 10);
  k.as(M.paving).cyl(0.95, 0.3, 0.24, '#D6C6A6', 0, 1.18, 0, 18).as(M.pool).cyl(0.84, 0.84, 0.03, '#4FB4C0', 0, 1.42, 0, 18).as(M.fall).cone(0.14, 0.6, '#E8F8FC', 0, 1.42, 0, 7);
}
export function parasol(k: Kit, x: number, z: number, c: string, r = 0.85): void {
  k.cyl(0.03, 0.03, 1.3, '#D9C9AC', x, 0, z, 5).cyl(r, r, 0.07, c, x, 1.0, z, 8).cone(r, 0.32, c, x, 1.07, z, 8);
}
export function table(k: Kit, x: number, z: number, c: string): void {
  k.as(M.wood).cyl(0.25, 0.25, 0.04, '#8A6242', x, 0.34, z, 8);
  for (let i = 0; i < 3; i++) k.as(M.wood).box(0.2, 0.22, 0.2, '#B08C62', x + Math.cos(i * 2.09 + x) * 0.44, 0, z + Math.sin(i * 2.09 + x) * 0.44);
  parasol(k, x, z, c);
}
export function planter(k: Kit, x: number, z: number, w = 0.9, d = 0.4): void {
  k.as(M.rock).box(w, 0.3, d, '#CDBB9B', x, 0, z).as(M.hedge).box(w * 0.9, 0.3, d * 0.8, '#7FA455', x, 0.28, z);
}

/** The block a venue stands in: its edges (from the venue's own middle), and on which of them houses stand. */
interface Block {
  x: readonly [number, number];
  z: readonly [number, number];
  back?: boolean;
  front?: boolean;
  left?: boolean;
  right?: boolean;
  /** How deep the houses are. */
  deep: number;
  floors: readonly [number, number];
}
const BLOCKS: Readonly<Record<string, Block>> = {
  'cinema-hall': { x: [-10.4, 8.4], z: [-8.2, 10.1], back: true, left: true, right: true, deep: 2.9, floors: [2, 3] },
  cafe: { x: [-9.4, 10.9], z: [-9.2, 9.1], back: true, left: true, right: true, deep: 3.2, floors: [2, 3] },
  restaurant: { x: [-9.9, 8.4], z: [-9.2, 9.1], back: true, left: true, right: true, deep: 3.3, floors: [2, 3] },
  'shopping-mall': { x: [-8.4, 10], z: [-9.2, 9.1], back: true, front: true, left: true, right: true, deep: 3.4, floors: [2, 3] },
  'hotel-lobby': { x: [-10.4, 8.4], z: [-10.1, 9], back: true, front: true, left: true, right: true, deep: 3.4, floors: [2, 4] },
  'game-arcade': { x: [-8.4, 11.9], z: [-10.1, 9], back: true, left: true, deep: 3, floors: [2, 3] },
  'wedding-registry-office': { x: [-9.9, 8.4], z: [-10.1, 9], back: true, deep: 2.8, floors: [2, 3] },
  courtroom: { x: [-8.4, 10], z: [-10.1, 9], back: true, front: true, left: true, right: true, deep: 3.4, floors: [2, 3] },
  nightclub: { x: [-7.5, 8], z: [-9.8, 9.6], deep: 0, floors: [2, 2] },
};
export const hasBlock = (id: string): boolean => id in BLOCKS;
/** Houses, cobbles and trees of a block; `empty`: no venue stands in it, so its middle is a square with a fountain. */
export function block(k: Kit, id: string, empty: boolean): void {
  const b = BLOCKS[id];
  if (!b) return;
  const r = dice(900 + id.length * 31 + id.charCodeAt(0));
  const [[x0, x1], [z0, z1], d] = [b.x, b.z, b.deep];
  const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  k.as(M.cobble).box(x1 - x0 + 1, 0.13, z1 - z0 + 1, '#C2B296', mx, 0, mz);
  k.at(0, 0.13, 0);
  if (b.back) row(k, mx, z0 + d / 2, Math.PI, x1 - x0, d, b.floors, 0.5, r);
  if (b.front) row(k, mx, z1 - d / 2, 0, x1 - x0, d, b.floors, 0.9, r);
  // houses on the sides leave the front open, so that the venue is seen
  const [p, q] = [z0 + d + 0.1, b.front ? z1 - d - 0.1 : z1 - (b.back ? 6.2 : 0)];
  if (b.left) row(k, x0 + d / 2, (p + q) / 2, -Math.PI / 2, q - p, d, b.floors, 0.5, r);
  if (b.right) row(k, x1 - d / 2, (p + q) / 2, Math.PI / 2, q - p, d, b.floors, 0.5, r);
  if (empty) {
    const cz = b.front ? mz : mz + 1.4;
    k.at(mx, 0, cz);
    fountain(k);
    k.up();
    for (const [x, z] of [[-3.7, -3.1], [3.7, -3.1], [-3.8, 3], [3.8, 3]] as const) k.tree(mx + x, cz + z, 1.05 + r() * 0.2, 0);
    for (const [x, z] of [[-3.6, 0.6], [3.6, 0.4], [0.4, 3.4]] as const) table(k, mx + x, cz + z, of(r, ['#E9DCC4', '#C46A50', '#E9DCC4']));
  } else for (const x of [x0 + 0.9, x1 - 0.9]) k.tree(x, z1 - 0.9, 0.95, 0).tree(x, z1 - 5, 0.8, 0);
  k.up();
}
