/** The pieces houses and apartment buildings are put together from, in three finenesses (see homeModels.ts). */
import type { MiniThing } from '../../homes/public.ts';
import { Kit, M, type Stuff } from './kit.ts';

export type Fineness = 0 | 1 | 2;

export const WHITE = '#FBF8F2';
export const WALL = '#F7EEDF';
export const LAWN = '#93B96C';
export const STONE = '#CFC7B9';
export const WOOD = '#A9784E';
export const FRAME = '#FDFBF6';
export const DARK = '#3B4150';
export const LIGHT = '#FFD79A';
export const PATHS = '#D9CEBC';

/** A window: its frame, the glass, bars across a wide one and a sill. (x, y, z) is the middle of its foot on the wall, `ry` the way it looks. */
export function pane(k: Kit, f: Fineness, w: number, h: number, x: number, y: number, z: number, ry: number, glow: number, frame = FRAME): void {
  k.at(x, y, z, ry);
  if (f > 0) k.as(M.glass).box(w, h, 0.1, LIGHT, 0, 0, 0, { glow });
  else {
    const e = 0.055;
    k.box(w + e * 2, e, 0.13, frame, 0, h, 0).box(w + e * 4, e, 0.2, frame, 0, -e, 0.02).box(e, h, 0.13, frame, -w / 2 - e / 2, 0, 0).box(e, h, 0.13, frame, w / 2 + e / 2, 0, 0);
    k.as(M.glass).box(w, h, 0.07, LIGHT, 0, 0, 0, { glow });
    const n = Math.min(5, Math.round(w / 0.62));
    for (let i = 1; i < n; i++) k.box(0.035, h, 0.1, frame, -w / 2 + (w * i) / n, 0, 0);
    if (h > 0.85 && w < 1.3) k.box(w, 0.035, 0.1, frame, 0, h * 0.62, 0);
  }
  k.up();
}
export function door(k: Kit, f: Fineness, x: number, z: number, color: string, ry = 0, y = 0, w = 0.7, h = 1.15): void {
  k.at(x, y, z, ry).as(M.wood).box(w, h, 0.1, color);
  if (!f) {
    k.box(w + 0.16, 0.08, 0.15, FRAME, 0, h, 0).box(0.08, h, 0.15, FRAME, -w / 2 - 0.04).box(0.08, h, 0.15, FRAME, w / 2 + 0.04).ball(0.035, '#E9C36A', w * 0.32, h * 0.46, 0.08, 0);
    k.as(M.paving).box(w + 0.5, 0.1, 0.5, STONE, 0, -0.02, 0.28).box(0.1, 0.16, 0.1, '#FFE3A8', w / 2 + 0.24, h * 0.72, 0.06, { glow: 0.8 });
  }
  k.up();
}
/** A pitched roof with eaves and gable walls, its ridge along x (`turned`: along z). (x, y, z): the middle of its foot. */
export function gable(k: Kit, f: Fineness, w: number, h: number, d: number, color: string, wall: string, x: number, y: number, z: number, turned = false, wallStuff: Stuff = M.plaster, stuff: Stuff = M.tile): void {
  k.at(x, y, z, turned ? Math.PI / 2 : 0);
  if (f === 2) k.as(stuff).roof(w, h, d, color);
  else {
    const t = 0.11;
    k.as(wallStuff).roof(w - 0.36, h * 0.94, d - 0.3, wall);
    const a = Math.atan2(h, d / 2), l = Math.hypot(h, d / 2) + t * 0.4;
    for (const s of [1, -1]) k.as(stuff).box(w, t, l, color, 0, h / 2 - t / 2, (s * d) / 4, { rx: s * a });
    if (!f) k.as(stuff).box(w + 0.04, 0.09, 0.2, color, 0, h - 0.02, 0);
  }
  k.up();
}
export function chimney(k: Kit, f: Fineness, x: number, y: number, z: number, h: number): void {
  k.as(M.brick).box(0.44, h, 0.44, '#A5614B', x, y, z);
  if (!f) k.box(0.54, 0.08, 0.54, STONE, x, y + h, z).cyl(0.1, 0.12, 0.2, '#8A4B38', x - 0.08, y + h + 0.08, z, 7);
}
/** A railing between two points. */
export function rail(k: Kit, f: Fineness, ax: number, az: number, bx: number, bz: number, y: number, h: number, glass: boolean): void {
  const l = Math.hypot(bx - ax, bz - az);
  if (l < 0.15 || f === 2) return;
  k.at((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax));
  if (glass) k.as(M.glass).box(l, h * 0.92, 0.03, '#DDEFF6');
  else {
    k.box(l, 0.035, 0.035, DARK, 0, h * 0.12, 0);
    if (!f) for (let i = 0; i <= Math.min(14, Math.round(l / 0.16)); i++) k.box(0.022, h, 0.022, DARK, -l / 2 + (l * i) / Math.max(1, Math.min(14, Math.round(l / 0.16))), 0, 0);
  }
  k.box(l, 0.045, 0.06, glass ? '#C9CED4' : DARK, 0, h, 0);
  k.up();
}
export function car(k: Kit, x: number, z: number, ry: number, c: string): void {
  k.at(x, 0.06, z, ry, 0.95).box(1.7, 0.32, 0.8, c, 0, 0.14, 0).box(0.98, 0.28, 0.7, c, -0.08, 0.46, 0).as(M.glass).box(1.02, 0.18, 0.62, '#4A6072', -0.08, 0.5, 0).as(M.glass).box(0.82, 0.18, 0.73, '#4A6072', -0.08, 0.5, 0);
  for (const s of [-0.52, 0.52]) k.box(0.34, 0.3, 0.86, '#22252C', s, 0, 0);
  k.box(0.04, 0.09, 0.62, '#FFF3C8', 0.86, 0.28, 0).box(0.04, 0.09, 0.62, '#C62F2F', -0.86, 0.28, 0).up();
}
/** Things of the garden, 1 = one unit of the map. */
export function thing(k: Kit, kind: MiniThing['k'], c: string, s: number): void {
  switch (kind) {
    case 'car':
      // it looks along z like every piece of a home
      k.at(0, 0, 0, Math.PI / 2, s * 2.55);
      car(k, 0, 0, 0, c);
      k.up();
      break;
    case 'swing':
      k.cyl(0.4 * s, 0.45 * s, 0.08 * s, DARK, 0, 0, 0, 8).box(0.07 * s, 1.9 * s, 0.07 * s, DARK, 0, 0, -0.45 * s).as(M.wood).ball(0.5 * s, c, 0, 1 * s, 0, 1);
      break;
    case 'planter':
      k.box(1.4 * s, 0.5 * s, 0.48 * s, c).as(M.hedge).box(1.3 * s, 0.45 * s, 0.42 * s, '#7FB24A', 0, 0.5 * s, 0);
      break;
    case 'topiary':
      k.box(0.5 * s, 0.45 * s, 0.5 * s, '#D9D4C8').as(M.leaf).ball(0.42 * s, '#6FA045', 0, 0.8 * s, 0, 1).as(M.leaf).ball(0.28 * s, '#6FA045', 0, 1.4 * s, 0, 1);
      break;
    case 'grill':
      k.box(1.4 * s, 0.9 * s, 0.55 * s, c).box(0.7 * s, 0.25 * s, 0.5 * s, '#5B6068', 0, 0.9 * s, 0);
      break;
    case 'lamp':
      k.box(0.1 * s, 3.1 * s, 0.1 * s, c).ball(0.26 * s, '#FFE3A8', 0, 3.3 * s, 0, 1, { glow: 1 });
      break;
    case 'bollard':
      k.box(0.12 * s, 0.7 * s, 0.12 * s, c).box(0.14 * s, 0.2 * s, 0.14 * s, '#FFE3A8', 0, 0.7 * s, 0, { glow: 1 });
      break;
    case 'bench':
      k.as(M.wood).box(1.4 * s, 0.1 * s, 0.5 * s, c, 0, 0.4 * s, 0).as(M.wood).box(1.4 * s, 0.4 * s, 0.08 * s, c, 0, 0.5 * s, -0.24 * s).box(1.2 * s, 0.4 * s, 0.3 * s, DARK);
      break;
    case 'flowers':
      for (let i = 0; i < 4; i++) k.ball(0.17 * s, i % 2 ? '#F4C04A' : c, ((i % 2) - 0.5) * 0.5 * s, 0.22 * s, ((i >> 1) - 0.5) * 0.5 * s, 0);
      break;
    case 'lounger':
      k.as(M.wood).box(0.66 * s, 0.24 * s, 1.35 * s, WOOD, 0, 0, 0.3 * s).box(0.6 * s, 0.09 * s, 1.3 * s, c, 0, 0.24 * s, 0.3 * s).box(0.6 * s, 0.09 * s, 0.75 * s, c, 0, 0.4 * s, -0.62 * s, { rx: 0.55 });
      break;
    case 'sofa':
      k.box(2 * s, 0.4 * s, 0.85 * s, c).box(2 * s, 0.78 * s, 0.22 * s, c, 0, 0, -0.34 * s);
      break;
    case 'parasol':
      k.cyl(0.05 * s, 0.05 * s, 2.3 * s, '#E9E2D4', 0, 0, 0, 5).cone(1.5 * s, 0.6 * s, c, 0, 2.05 * s, 0, 8);
      break;
    case 'tub':
      k.as(M.wood).cyl(1.05 * s, 1.05 * s, 0.85 * s, c, 0, 0, 0, 14).as(M.pool).cyl(0.9 * s, 0.9 * s, 0.04 * s, '#58C9E0', 0, 0.85 * s, 0, 14);
      break;
    case 'pergola':
      for (const x of [-1.8, 1.8]) for (const z of [-1.3, 1.3]) k.as(M.wood).box(0.13 * s, 2.4 * s, 0.13 * s, WOOD, x * s, 0, z * s);
      for (let i = 0; i < 7; i++) k.as(M.wood).box(0.12 * s, 0.14 * s, 3 * s, WOOD, (-1.95 + i * 0.65) * s, 2.4 * s, 0);
      break;
    case 'fire':
      k.as(M.rock).cyl(0.55 * s, 0.6 * s, 0.4 * s, c, 0, 0, 0, 9).cone(0.3 * s, 0.6 * s, '#FFB04A', 0, 0.35 * s, 0, 6, { glow: 1 });
      break;
    case 'table':
      k.as(M.wood).box(1.1 * s, 0.09 * s, 2.2 * s, c, 0, 0.7 * s, 0).box(0.14 * s, 0.7 * s, 1.6 * s, c);
      for (const x of [-0.95, 0.95]) k.as(M.wood).box(0.36 * s, 0.42 * s, 2.2 * s, c, x * s, 0, 0);
      break;
    case 'fountain':
      k.as(M.paving).cyl(2.2 * s, 2.4 * s, 0.5 * s, c, 0, 0, 0, 16).as(M.pool).cyl(1.95 * s, 1.95 * s, 0.05 * s, '#58C9E0', 0, 0.48 * s, 0, 16).cyl(0.2 * s, 0.4 * s, 1.7 * s, c, 0, 0.5 * s, 0, 8).cyl(0.9 * s, 0.35 * s, 0.25 * s, c, 0, 1.7 * s, 0, 12);
      break;
    case 'bush':
      k.as(M.leaf).ball(0.6 * s, '#7FB24A', 0, 0.45 * s, 0, 1).as(M.leaf).ball(0.42 * s, '#93C458', 0.4 * s, 0.35 * s, 0.2 * s, 1);
      break;
    default:
      k.as(M.rock).cyl(0.35 * s, 0.7 * s, 0.6 * s, '#A59C90', 0, 0, 0, 6);
  }
}
/** A tree with a full crown. */
export function tree(k: Kit, f: Fineness, x: number, z: number, s: number, kind: number, y = 0): void {
  if (f === 2) return;
  if (f === 1) {
    const leaf = ['#7DB04A', '#55946A', '#A6CC5C', '#F2A7C3', '#7DBB50'][kind]!;
    if (kind === 1) k.as(M.leaf).cone(0.95 * s, 2.5 * s, leaf, x, y + 0.3 * s, z, 6);
    else k.as(M.leaf).ball(0.98 * s, leaf, x, y + 1.5 * s, z, 1);
    return;
  }
  k.tree(x, z, s, kind, y);
}
