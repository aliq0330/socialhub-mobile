/** Houses on the map: a home's own outline or one of the ready-made ones, and the ground they stand on. */
import { miniFrame, readMini, type Mini } from '../../homes/public.ts';
import { ROOFS, type StyleId } from '../engine/land.ts';
import type { Area, Plot } from '../engine/layout.ts';
import { Kit, type Solid } from './kit.ts';

const WHITE = '#FFFFFF';
const WALL = '#FFF6E8';
const DOOR = '#5B3B8C';
const LAWN = '#8FD98A';
const STONE = '#D9D3EC';

export interface HouseLook {
  style: StyleId;
  roof: number;
  mini: unknown;
  /** Somebody is in: the windows shine. */
  lit: boolean;
}
/** What stands on a plot: nothing yet (for sale), a house, or a house nothing is known of yet. */
export type PlotState = { kind: 'free' } | { kind: 'house'; look: HouseLook };

function drawOwn(k: Kit, m: Mini, glow: number): void {
  const f = miniFrame(m);
  const s = Math.min(7.3 / f.size, 0.62);
  // a little higher than it is, so that it reads from far above
  const up = 1.12;
  const X = (x: number) => (x - f.x) * s;
  const Z = (z: number) => (z - f.z) * s;
  const Y = (y: number) => y * s * up;
  const outline = (p: readonly number[]) => {
    const out: [number, number][] = [];
    for (let i = 0; i < p.length; i += 2) out.push([X(p[i]!), Z(p[i + 1]!)]);
    return out;
  };
  for (const a of m.areas) {
    const p = outline(a.shape).map(([x, z]) => [Math.max(-3.8, Math.min(3.8, x)), Math.max(-3.8, Math.min(3.8, z))] as const);
    k.prism(p, a.water ? 0.07 : 0.04, a.c, 0.01);
  }
  const first = m.levels[0];
  if (first) for (const o of first.shape) k.prism(outline(o), Y(first.y), first.edge);
  m.levels.forEach((l, i) => {
    const flat = !m.levels[i + 1];
    for (const o of l.shape) {
      const p = outline(o);
      k.prism(p, Y(l.h), l.wall, Y(l.y));
      k.prism(p, Y(flat ? 0.42 : 0.25), l.edge, Y(l.y + l.h));
    }
  });
  for (const r of m.roofs) {
    const w = r.w * s, d = r.d * s, h = r.h * s * up;
    const [x, y, z] = [X(r.x), Y(r.y), Z(r.z)];
    if (r.k === 1) k.hip(w, h, d, r.c, x, y, z);
    else if (r.turned) k.roof(d, h, w, r.c, x, y, z, Math.PI / 2);
    else k.roof(w, h, d, r.c, x, y, z);
  }
  for (const h of m.holes) k.box(h.w * s, Y(h.h), 0.62 * s, h.door ? DOOR : '#BFE4FF', X(h.x), Y(h.y), Z(h.z), { ry: h.a, glow: h.door ? 0 : glow });
  for (const t of m.trees) {
    const size = Math.max(0.35, (t.h * s) / 2.6);
    if (Math.max(Math.abs(X(t.x)), Math.abs(Z(t.z))) + size < 4.5) k.tree(X(t.x), Z(t.z), size, t.k);
  }
}

function drawReady(k: Kit, style: StyleId, roof: string, glow: number): void {
  const win = (w: number, h: number, x: number, y: number, z: number, side = false) => (side ? k.box(0.08, h, w, '#FFE9A8', x, y, z, { glow }) : k.box(w, h, 0.08, '#FFE9A8', x, y, z, { glow }));
  switch (style) {
    case 'villa':
      k.box(4.6, 1.5, 3.2, WALL, -0.2, 0, -0.6).box(5, 0.18, 3.6, WHITE, -0.2, 1.5, -0.6).box(2.8, 1.3, 2.6, roof, -1, 1.68, -0.8).box(3.2, 0.18, 3, WHITE, -1, 2.98, -0.8);
      k.box(0.7, 1.1, 0.08, DOOR, -0.9, 0, 1.03).box(2.6, 0.08, 1.3, WHITE, 1.4, 0, 2.5).box(2.2, 0.1, 0.95, '#3EC6F2', 1.4, 0.03, 2.5);
      win(1.9, 0.9, 0.9, 0.35, 1.03);
      win(1.7, 0.7, -1, 2, 0.53);
      break;
    case 'tower':
      k.box(2.6, 3.6, 2.6, WALL, -0.8, 0, -0.6).hip(3.2, 1.9, 3.2, roof, -0.8, 3.6, -0.6).box(2.6, 1.5, 2.2, WALL, 1.3, 0, -0.3).roof(2.8, 1.1, 2.6, roof, 1.4, 1.5, -0.3);
      k.box(0.75, 1.15, 0.08, DOOR, -0.8, 0, 0.73).cyl(0.03, 0.03, 0.9, WHITE, -0.8, 5.3, -0.6, 5).box(0.5, 0.3, 0.04, '#D7FF3E', -0.52, 5.85, -0.6);
      win(0.7, 0.7, -0.8, 2.3, 0.73);
      win(0.7, 0.6, 1.4, 0.5, 0.83);
      win(0.7, 0.7, 0.52, 2.3, -0.6, true);
      break;
    case 'treehouse':
      k.cyl(0.55, 0.85, 2.6, '#8A5A44', 0, 0, -0.5, 8).cyl(0.2, 0.3, 1.5, '#8A5A44', 1, 1.3, -1.2, 6, { rz: -0.7 });
      k.box(4, 0.2, 3.4, '#B98662', 0, 2.4, -0.4).box(2.4, 1.5, 2, '#E8C79A', -0.2, 2.6, -0.6).roof(3, 1.2, 2.7, roof, -0.2, 4.1, -0.6);
      for (const [x, z, r] of [[1.9, -1.6, 1.3], [-2, -1.7, 1.2], [0.4, -2.4, 1.4]] as const) k.ball(r, '#3FB27F', x, 4.1, z, 1);
      for (const x of [-1.9, 1.9]) k.box(0.08, 0.6, 3.4, '#8A5A44', x, 2.6, -0.4);
      k.box(4, 0.08, 0.08, '#8A5A44', 0, 3.1, 1.25);
      for (let i = 0; i < 7; i++) k.box(0.8, 0.08, 0.22, '#B98662', 1.1, 0.3 + i * 0.34, 2.6 - i * 0.2);
      k.box(0.6, 1, 0.08, DOOR, -0.7, 2.6, 0.43);
      win(0.6, 0.6, 0.35, 3, 0.43);
      break;
    case 'lighthouse':
      k.cyl(1, 1.5, 1.6, WHITE, -0.9, 0, -0.6, 14).cyl(0.88, 1, 1.3, roof, -0.9, 1.6, -0.6, 14).cyl(0.78, 0.88, 1.3, WHITE, -0.9, 2.9, -0.6, 14).cyl(1.1, 1.1, 0.16, DOOR, -0.9, 4.2, -0.6, 14);
      k.cyl(0.6, 0.6, 0.9, '#FFE27A', -0.9, 4.36, -0.6, 12, { glow: 1 }).cone(0.95, 0.8, roof, -0.9, 5.26, -0.6, 14);
      k.box(2.6, 1.4, 2.2, WALL, 1.4, 0, -0.4).roof(3, 1, 2.7, roof, 1.4, 1.4, -0.4).box(0.65, 1.05, 0.08, DOOR, 0.9, 0, 0.73);
      win(0.6, 0.55, 1.9, 0.5, 0.73);
      win(0.4, 0.5, -0.9, 2, 0.35);
      break;
    case 'dome':
      k.cyl(2.5, 2.6, 0.5, STONE, -0.2, 0, -0.5, 18).dome(2.4, WHITE, -0.2, 0.5, -0.5, 18, 6).cyl(0.5, 0.5, 0.12, roof, -0.2, 2.88, -0.5, 12).dome(1, roof, 2.2, 0, 0.8, 12, 4);
      k.box(1, 1.3, 0.5, roof, -0.2, 0, 1.9).box(0.7, 1.05, 0.08, DOOR, -0.2, 0, 2.17);
      for (let i = 0; i < 7; i++) if (i !== 0) k.box(0.62, 0.62, 0.14, '#A9DDFF', -0.2 + Math.sin((i / 7) * 6.283) * 2.13, 1.1, -0.5 + Math.cos((i / 7) * 6.283) * 2.13, { ry: (i / 7) * 6.283, glow });
      k.cyl(0.04, 0.04, 1.2, WHITE, -0.2, 2.95, -0.5, 5).ball(0.16, '#FFE27A', -0.2, 4.2, -0.5, 1, { glow: 1 });
      break;
    case 'castle':
      k.box(4.2, 1.7, 3.2, STONE, 0, 0, -0.5).box(2.2, 2.6, 1.9, STONE, 0, 1.7, -0.9);
      for (let i = -2; i <= 2; i++) k.box(0.42, 0.34, 0.3, STONE, i * 0.85, 1.7, 0.95);
      for (const [x, z, h] of [[-2.1, 0.9, 3], [2.1, 0.9, 3], [-2.1, -2, 3.6], [2.1, -2, 3.6]] as const) k.cyl(0.72, 0.78, h, '#E9E4F8', x, 0, z, 10).cone(0.98, 1.5, roof, x, h, z, 10);
      k.hip(2.6, 1.7, 2.3, roof, 0, 4.3, -0.9).cyl(0.03, 0.03, 0.8, WHITE, 0, 5.9, -0.9, 5).box(0.55, 0.32, 0.04, '#D7FF3E', 0.28, 6.35, -0.9);
      k.box(1, 1.25, 0.1, DOOR, 0, 0, 1.13);
      win(0.45, 0.75, -0.55, 2.9, 0.08);
      win(0.45, 0.75, 0.55, 2.9, 0.08);
      for (const x of [-2.1, 2.1]) win(0.32, 0.5, x, 1.7, 1.66);
      break;
    default:
      k.box(3.8, 1.6, 2.8, WALL, 0, 0, -0.5).roof(4.4, 1.6, 3.5, roof, 0, 1.6, -0.5).box(0.45, 1.1, 0.45, WHITE, 1.2, 2.2, -1).box(0.75, 1.15, 0.08, DOOR, 0, 0, 0.93);
      win(0.75, 0.65, -1.2, 0.55, 0.93);
      win(0.75, 0.65, 1.2, 0.55, 0.93);
      win(0.8, 0.65, 1.92, 0.55, -0.5, true);
  }
}

const PATH: Partial<Record<StyleId, number>> = { villa: -0.9, tower: -0.8, lighthouse: 0.9 };
/** A house with its ground, the front towards +z. */
export function drawHouse(k: Kit, look: HouseLook, seed: number): void {
  const mini = look.style === 'own' ? readMini(look.mini) : null;
  const own = mini && mini.levels.length > 0 ? mini : null;
  const glow = look.lit ? 1 : 0.22;
  k.box(8, 0.1, 8, own ? own.ground : LAWN);
  for (const s of [-1, 1]) k.box(0.12, 0.42, 7.8, WHITE, s * 3.9, 0.1, 0).box(2.7, 0.42, 0.12, WHITE, s * 2.55, 0.1, 3.9);
  k.box(7.8, 0.42, 0.12, WHITE, 0, 0.1, -3.9);
  k.at(0, 0.1, 0);
  if (own) drawOwn(k, own, glow);
  else {
    const style = look.style === 'own' ? 'cottage' : look.style;
    k.box(1, 0.05, 2.7, '#F3E7D8', PATH[style] ?? 0, 0, 2.5);
    drawReady(k, style, ROOFS[look.roof] ?? ROOFS[0]!, glow);
    k.tree(2.9, -2.9, 0.8, (seed * 3) % 4);
    if (seed % 2) k.tree(-3, 2.6, 0.55, 0);
  }
  k.up();
}
/** Ground for sale: four pegs and a sign. */
function drawFree(k: Kit): void {
  k.box(7.6, 0.08, 7.6, '#C9EFBF').box(6.6, 0.09, 6.6, '#A6E3A0');
  for (const x of [-3.6, 3.6]) for (const z of [-3.6, 3.6]) k.box(0.22, 0.7, 0.22, WHITE, x, 0, z);
  k.box(0.12, 1.1, 0.12, '#8A5A44', 0, 0, 2.6).box(1.3, 0.7, 0.1, '#D7FF3E', 0, 0.95, 2.66);
}

/** One neighbourhood, in the coordinates of the world. */
export function areaSolid(area: Area, state: (p: Plot) => PlotState | null): Solid {
  const k = new Kit();
  for (const p of area.plots) {
    const s = state(p);
    if (!s) continue;
    k.at(p.x, 0, p.z, p.ry);
    if (s.kind === 'free') drawFree(k);
    else drawHouse(k, s.look, p.no);
    k.up();
  }
  return k.solid();
}
/** Height a sign over this house stands at. */
export function topOf(look: Pick<HouseLook, 'style' | 'mini'>): number {
  if (look.style === 'own') {
    const m = readMini(look.mini);
    if (!m?.levels.length) return 4.2;
    const s = Math.min(7.3 / miniFrame(m).size, 0.62) * 1.12;
    return 0.8 + s * Math.max(...m.levels.map((l) => l.y + l.h + 0.4), ...m.roofs.map((r) => r.y + r.h));
  }
  return { cottage: 4.2, villa: 4.2, tower: 7, treehouse: 6.2, lighthouse: 6.8, dome: 5, castle: 7.2 }[look.style];
}
