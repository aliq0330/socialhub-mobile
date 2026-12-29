/** Trees: which stand where on an island (pure) and what each kind looks like from near and from far. */
import { heightAt, landAt, onceOn, type Ground } from '../engine/ground.ts';
import { VENUE_SPOTS } from '../engine/layout.ts';
import { streetsOf, trace } from '../engine/streets.ts';
import { cloudy, dice, noise, themeOf, wetMain, type Theme } from '../engine/terrain.ts';
import { Kit, M, type Solid } from './kit.ts';

export const FLORA = ['oak', 'pine', 'cypress', 'fir', 'palm', 'poplar', 'bush', 'rock'] as const;
export type Flora = (typeof FLORA)[number];
export interface Plant {
  kind: Flora;
  x: number;
  y: number;
  z: number;
  s: number;
  turn: number;
  /** Colour of its leaves. */
  tint: string;
}

/** What grows on an island: kinds (how often) and colours. */
const WOODS: Readonly<Record<Theme, { kinds: readonly [Flora, number][]; tints: Readonly<Partial<Record<Flora, readonly string[]>>>; thick: number }>> = {
  green: { kinds: [['oak', 6], ['pine', 3], ['cypress', 2], ['bush', 1]], thick: 1, tints: { oak: ['#6C9440', '#7FA24C', '#5C8438', '#93A95E', '#587A3C'], pine: ['#54803C', '#64903F', '#4C743A'], cypress: ['#456B36', '#507839'], palm: ['#6E9A45', '#7FA64C'], bush: ['#74984A', '#8CA35A', '#A9AE78', '#66893F'], rock: ['#A59C90', '#B8AE9F'] } },
  tropic: { kinds: [['palm', 5], ['oak', 4], ['bush', 2]], thick: 1.05, tints: { oak: ['#62C45C', '#7DD462', '#4FB060', '#A2DE62'], fir: ['#5CA068'], palm: ['#8AD862', '#A4E268', '#6FC860'], poplar: ['#6DB54A'], bush: ['#3FA04A', '#E0588C', '#F0B23C', '#58B04A'], rock: ['#8C8279'] } },
  snow: { kinds: [['fir', 9], ['poplar', 1]], thick: 1.1, tints: { oak: ['#C9D8DC'], fir: ['#8FB0A6', '#A9C3BE', '#6F9A8E', '#C4D6D6'], palm: ['#8FB0A6'], poplar: ['#D5DEE4', '#BFCDD6'], bush: ['#B7CBCB', '#8FB0A6'], rock: ['#9AA0AA'] } },
  autumn: { kinds: [['oak', 7], ['poplar', 2], ['fir', 1]], thick: 1.05, tints: { oak: ['#E2872F', '#D8602C', '#EDB23A', '#B8452C', '#C99A34'], fir: ['#5E7F45'], palm: ['#C99A34'], poplar: ['#F0BE45', '#E59A34'], bush: ['#D8602C', '#C99A34', '#8E9A45'], rock: ['#8F8272'] } },
  blossom: { kinds: [['oak', 8], ['poplar', 1], ['bush', 2]], thick: 0.95, tints: { oak: ['#F6B4CB', '#F09ABC', '#FAD0DE', '#EFA7C6', '#7FB255'], fir: ['#4A8650'], palm: ['#7FB255'], poplar: ['#8DBB4E'], bush: ['#E982AE', '#7FB255', '#B47BD0'], rock: ['#9A9290'] } },
  sun: { kinds: [['cypress', 3], ['pine', 2], ['oak', 4], ['palm', 1], ['bush', 2]], thick: 0.7, tints: { oak: ['#7F9A45', '#93A652', '#6B8C42'], fir: ['#4F7F45'], palm: ['#7FA548'], cypress: ['#456B36', '#507839'], pine: ['#5E8640', '#6D9445'], bush: ['#B79AD6', '#8FA24C', '#D77FA0'], rock: ['#B5A58C'] } },
};

/** Everything that grows wild, in small steps; the same for everybody. The most important come first, so that a slow phone may leave out the rest. */
export const plantsOf = onceOn(makePlants);
function* makePlants(g: Ground): Generator<void, Plant[]> {
  const n = g.n;
  const theme = themeOf(n);
  const wood = WOODS[theme];
  const r = dice(700 + n * 13);
  const out: Plant[] = [];
  const pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length) % l.length]!;
  const sum = wood.kinds.reduce((a, k) => a + k[1], 0);
  const kind = (): Flora => {
    let v = r() * sum;
    for (const [k, w] of wood.kinds) if ((v -= w) <= 0) return k;
    return 'oak';
  };
  const add = (k: Flora, x: number, z: number, s: number) => out.push({ kind: k, x, y: heightAt(g, x, z) - 0.08, z, s, turn: r() * 6.283, tint: pick(wood.tints[k] ?? wood.tints.oak!) });
  const w = (g.nx - 1) * g.step, d = (g.nz - 1) * g.step;
  const cell = 3.5;
  const used = (x: number, z: number) => {
    const i = Math.round((x - g.x0) / g.step), j = Math.round((z - g.z0) / g.step);
    return i < 0 || j < 0 || i >= g.nx || j >= g.nz ? 1 : g.used[j * g.nx + i]!;
  };
  let row = 0;
  for (let z = g.z0; z < g.z0 + d; z += cell) {
    for (let x = g.x0; x < g.x0 + w; x += cell) {
      const px = x + r() * cell, pz = z + r() * cell;
      const luck = r(), size = r();
      const land = landAt(g, px, pz);
      if (land < 2.5) continue;
      const u = used(px, pz);
      if (land < 9) {
        // the beach: a palm here and there, stones where the coast is rough
        if (theme !== 'snow' && luck < 0.05 && u < 0.1 && land > 5 && heightAt(g, px, pz) < 1) add('palm', px, pz, 0.95 + size * 0.5);
        else if (luck > 0.955 && u < 0.1) add('rock', px, pz, 0.35 + size * 0.7);
        continue;
      }
      if (n === 1) {
        if (wetMain(px, pz) > -2.2) continue;
        if (VENUE_SPOTS.some((v) => Math.abs(px - v.x) < v.size + 1.5 && Math.abs(pz - v.z) < v.size + 1.5)) continue;
      }
      const town = n > 1 ? Math.hypot(px, pz) < 104 : px > -84 && px < 96 && pz > -30 && pz < 67;
      if (u > (town ? 0.82 : 0.42)) continue;
      // in the towns: single trees and bushes where nothing is built
      if (town) {
        if (luck < 0.42) add(kind(), px, pz, 0.62 + size * 0.5);
        else if (luck > 0.84) add('bush', px, pz, 0.4 + size * 0.4);
        continue;
      }
      const h = heightAt(g, px, pz);
      const steep = Math.abs(heightAt(g, px + 1.5, pz) - heightAt(g, px - 1.5, pz)) + Math.abs(heightAt(g, px, pz + 1.5) - heightAt(g, px, pz - 1.5));
      if (h > 27 || steep > 5.2) {
        if (luck > 0.93) add('rock', px, pz, 0.6 + size * 1.3);
        continue;
      }
      // woods and clearings
      const grove = cloudy(px * 0.022 + n * 5, pz * 0.022) + (h > 6 ? 0.3 : 0) - u * 0.5;
      if (luck < Math.max(0.12, 0.52 + grove * 1.9) * wood.thick) add(h > 12 && theme === 'green' ? 'pine' : kind(), px, pz, 0.85 + size * 0.85);
      else if (luck > 0.95) add('bush', px, pz, 0.5 + size * 0.6);
    }
    if (++row % 2 === 0) yield;
  }
  // along the streets, at even distances
  const line = theme === 'tropic' || theme === 'sun' ? 'palm' : theme === 'snow' ? 'fir' : 'oak';
  for (const s of streetsOf(n)) {
    if (s.path) continue;
    const p = trace(s, 1);
    let gone = 3;
    for (let i = 1; i < p.length - 2; i++) {
      const [ax, az] = p[i - 1]!, [bx, bz] = p[i]!;
      const l = Math.hypot(bx - ax, bz - az) || 1;
      gone += l;
      if (gone < 6.2) continue;
      gone = 0;
      for (const side of [-1, 1]) {
        const k = side * (s.wide / 2 + 0.95);
        const x = bx - ((bz - az) / l) * k, z = bz + ((bx - ax) / l) * k;
        if (!crossing(n, s, x, z)) add(line, x, z, line === 'palm' ? 0.8 : line === 'fir' ? 0.55 : 0.66 + noise(x, z) * 0.1);
      }
    }
    yield;
  }
  // in another order: whoever draws only a part of them still has woods everywhere
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
const lines = new Map<number, { wide: number; p: ReturnType<typeof trace>; s: unknown }[]>();
/** Is the point on (or next to) a street other than this one? */
export function crossing(n: number, own: unknown, x: number, z: number, room = 1.5): boolean {
  const key = n <= 1 ? 0 : ((n - 2) % 3) + 1;
  let l = lines.get(key);
  if (!l) lines.set(key, (l = streetsOf(n).map((s) => ({ s, wide: s.wide, p: trace(s, 1.4) }))));
  return l.some((o) => o.s !== own && o.p.some(([a, b]) => Math.hypot(a - x, b - z) < o.wide / 2 + room));
}

const W = '#FFFFFF';
/** 0 near, 1 middle, 2 far. The leaves are white: every tree has its own tint. */
const SHAPES: Readonly<Record<Flora, readonly ((k: Kit) => void)[]>> = {
  oak: [
    (k) => {
      k.cyl(0.1, 0.19, 1.2, '#7A6450', 0, 0, 0, 6).as(M.leaf).crown(1.02, '#F2F2F2', 0, 1.85, 0, 2, 0.84, 1);
      for (const [x, y, z, r] of [[0.66, 1.45, 0.24, 0.62], [-0.56, 1.5, 0.46, 0.6], [-0.2, 1.4, -0.66, 0.62]] as const) k.as(M.leaf).crown(r, '#E6E6E6', x, y, z, 1, 0.85, x * 9);
    },
    (k) => k.cyl(0.12, 0.18, 0.9, '#7A6450', 0, 0, 0, 3).as(M.leaf).crown(1.12, '#EDEDED', 0, 1.7, 0, 1, 0.88, 1),
    (k) => k.as(M.leaf).ball(1.08, '#E4E4E4', 0, 1.6, 0, 0),
  ],
  // the umbrella pines of the coast
  pine: [
    (k) => {
      k.cyl(0.09, 0.17, 2.5, '#8E5F42', 0, 0, 0, 6).as(M.leaf).crown(1.25, '#F0F0F0', 0, 2.75, 0, 2, 0.36, 2);
      for (const [x, y, z, r] of [[0.62, 2.95, 0.2, 0.66], [-0.5, 3, 0.4, 0.62], [-0.1, 2.98, -0.6, 0.6]] as const) k.as(M.leaf).crown(r, '#FFFFFF', x, y, z, 1, 0.5, x * 7);
    },
    (k) => k.cyl(0.1, 0.17, 2.4, '#8E5F42', 0, 0, 0, 3).as(M.leaf).crown(1.35, '#EFEFEF', 0, 2.75, 0, 1, 0.42, 2),
    (k) => k.as(M.leaf).cyl(0.7, 1.25, 0.8, '#E6E6E6', 0, 2.3, 0, 6),
  ],
  cypress: [
    (k) => k.cyl(0.07, 0.1, 0.5, '#7A6450', 0, 0, 0, 5).as(M.leaf).crown(0.5, '#EDEDED', 0, 1.85, 0, 2, 3.4, 3),
    (k) => k.as(M.leaf).crown(0.52, '#EDEDED', 0, 1.85, 0, 1, 3.3, 3),
    (k) => k.as(M.leaf).cone(0.5, 3.6, '#E4E4E4', 0, 0.2, 0, 5),
  ],
  fir: [
    (k) => {
      k.cyl(0.09, 0.15, 0.7, '#6B4F3B', 0, 0, 0, 5);
      for (const [r, h, y, c] of [[1, 1.3, 0.45, '#DADADA'], [0.82, 1.2, 1.1, '#E8E8E8'], [0.6, 1.1, 1.8, '#F4F4F4'], [0.36, 0.9, 2.5, W]] as const) k.as(M.leaf).cone(r, h, c, 0, y, 0, 9);
    },
    (k) => k.as(M.leaf).cone(0.98, 1.7, '#E2E2E2', 0, 0.4, 0, 6).as(M.leaf).cone(0.66, 1.8, '#F4F4F4', 0, 1.5, 0, 6),
    (k) => k.as(M.leaf).cone(0.95, 2.9, '#ECECEC', 0, 0.4, 0, 6),
  ],
  palm: [
    (k) => {
      k.cyl(0.1, 0.14, 1.3, '#A98359', 0.04, 0, 0, 6, { rz: -0.08 }).cyl(0.08, 0.1, 1.3, '#B28C60', 0.2, 1.24, 0, 6, { rz: -0.17 });
      for (let i = 0; i < 8; i++) k.at(0.32, 2.5, 0, i * 0.785 + 0.2).as(M.leaf).box(0.3, 0.04, 0.75, '#EFEFEF', 0, 0.02, 0.36, { rx: -0.1 }).as(M.leaf).box(0.24, 0.04, 0.75, W, 0, -0.2, 0.98, { rx: 0.65 }).up();
    },
    (k) => {
      k.cyl(0.09, 0.14, 2.5, '#A98359', 0.1, 0, 0, 4, { rz: -0.08 });
      for (let i = 0; i < 5; i++) k.at(0.2, 2.5, 0, i * 1.257).as(M.leaf).box(0.36, 0.05, 1.4, '#F2F2F2', 0, -0.2, 0.62, { rx: 0.3 }).up();
    },
    (k) => k.as(M.leaf).cone(1.1, 0.7, '#EDEDED', 0.15, 2, 0, 5),
  ],
  poplar: [
    (k) => k.cyl(0.08, 0.13, 0.7, '#8A735A', 0, 0, 0, 6).as(M.leaf).ball(0.52, '#E4E4E4', 0, 1.1, 0, 1).as(M.leaf).ball(0.55, '#F0F0F0', 0.05, 1.8, 0, 1).as(M.leaf).ball(0.42, W, -0.02, 2.5, 0.03, 1).as(M.leaf).cone(0.32, 0.9, W, 0, 2.6, 0, 7),
    (k) => k.as(M.leaf).cyl(0.5, 0.42, 1.5, '#E6E6E6', 0, 0.5, 0, 6).as(M.leaf).cone(0.5, 1.4, W, 0, 2, 0, 6),
    (k) => k.as(M.leaf).cone(0.55, 3.2, '#EDEDED', 0, 0.3, 0, 5),
  ],
  bush: [
    (k) => k.as(M.leaf).crown(0.64, '#EDEDED', 0, 0.32, 0, 1, 0.8, 4).as(M.leaf).crown(0.46, '#FFFFFF', 0.46, 0.28, 0.2, 1, 0.8, 5).as(M.leaf).crown(0.42, '#E0E0E0', -0.38, 0.24, 0.28, 1, 0.8, 6),
    (k) => k.as(M.leaf).ball(0.7, '#E4E4E4', 0, 0.3, 0, 0),
    () => {},
  ],
  rock: [
    (k) => k.as(M.rock).cyl(0.4, 0.85, 0.8, '#A59C90', 0, -0.1, 0, 5, { rz: 0.16, ry: 0.4 }).as(M.rock).cyl(0.22, 0.48, 0.5, '#8F867C', 0.7, -0.08, 0.35, 5, { rx: 0.14 }),
    (k) => k.as(M.rock).cyl(0.4, 0.85, 0.75, '#A59C90', 0, -0.1, 0, 4),
    (k) => k.as(M.rock).cone(0.85, 0.9, '#A59C90', 0, -0.1, 0, 4),
  ],
};
const shapes = new Map<string, Solid>();
export function plantShape(kind: Flora, level: 0 | 1 | 2): Solid {
  const key = kind + level;
  let s = shapes.get(key);
  if (!s) {
    const k = new Kit();
    SHAPES[kind][level]!(k);
    shapes.set(key, (s = k.solid()));
  }
  return s;
}
