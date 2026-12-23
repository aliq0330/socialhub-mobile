/** The ground of an island as people have made it: levelled under plots and streets, on an even grid. Pure. */
import { islandAt, PLOT, sizeOf } from './layout.ts';
import { streetsOf, trace } from './streets.ts';
import { bedOf, clamp, heightOf, lastPoint, lerp, smooth } from './terrain.ts';

export interface Ground {
  n: number;
  x0: number;
  z0: number;
  /** Points along x and along z. */
  nx: number;
  nz: number;
  step: number;
  h: Float32Array;
  /** 0..1 how much the point belongs to a plot or a street. */
  used: Float32Array;
  /** How far inside the coast, and inside the water of the island, the point lies. */
  land: Float32Array;
  wet: Float32Array;
}

const kept = new Map<number, Ground>();
const STEP = { main: 2.3, homes: 2.7 };

/** Works the ground out in small steps; it is kept from then on. */
export function* makeGround(n: number): Generator<void, Ground> {
  const had = kept.get(n);
  if (had) return had;
  const s = sizeOf(n);
  const step = n <= 1 ? STEP.main : STEP.homes;
  const nx = Math.round(s.w / step) + 1;
  const nz = Math.round(s.d / step) + 1;
  const x0 = s.x - ((nx - 1) * step) / 2;
  const z0 = s.z - ((nz - 1) * step) / 2;
  const g: Ground = { n, x0, z0, nx, nz, step, h: new Float32Array(nx * nz), used: new Float32Array(nx * nz), land: new Float32Array(nx * nz), wet: new Float32Array(nx * nz) };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const q = j * nx + i;
      g.h[q] = heightOf(n, x0 + i * step, z0 + j * step);
      g.land[q] = lastPoint.land;
      g.wet[q] = lastPoint.wet;
    }
    if (j % 8 === 7) yield;
  }
  // what is built levels the ground around it: the nearest has the most to say
  const sum = new Float32Array(nx * nz);
  const all = new Float32Array(nx * nz);
  const level = (x: number, z: number, y: number, reach: number, far: (dx: number, dz: number) => number) => {
    const i0 = Math.max(0, Math.floor((x - reach - x0) / step)), i1 = Math.min(nx - 1, Math.ceil((x + reach - x0) / step));
    const j0 = Math.max(0, Math.floor((z - reach - z0) / step)), j1 = Math.min(nz - 1, Math.ceil((z + reach - z0) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const w = 1 - far(x0 + i * step - x, z0 + j * step - z);
      if (w <= 0) continue;
      const q = j * nx + i;
      const k = w ** 4;
      sum[q]! += k * y;
      all[q]! += k;
      if (w > g.used[q]!) g.used[q] = w;
    }
  };
  const is = islandAt(n);
  for (const a of is.areas) for (const p of a.plots) {
    const c = Math.cos(p.ry), sn = Math.sin(p.ry);
    level(p.x - is.x, p.z - is.z, p.y, PLOT + 5, (dx, dz) => smooth(PLOT / 2 + 1.6, PLOT / 2 + 6.5, Math.max(Math.abs(c * dx - sn * dz), Math.abs(sn * dx + c * dz))));
  }
  yield;
  for (const s of streetsOf(n)) {
    for (const [x, z] of trace(s, 2.4)) {
      const y = bedOf(n, x, z);
      level(x, z, y, s.wide / 2 + 6.5, (dx, dz) => smooth(s.wide / 2 + 1.7, s.wide / 2 + 6, Math.hypot(dx, dz)));
    }
  }
  for (let q = 0; q < sum.length; q++) if (all[q]! > 0) g.h[q] = lerp(g.h[q]!, sum[q]! / all[q]!, clamp(g.used[q]! * 1.25, 0, 1));
  // under a plot the ground lies a little lower than its garden, right up to the fence, so that it never looks through
  // (between two plots of a slope the lower one decides: the upper one stands on its wall)
  const low = new Float32Array(nx * nz).fill(1e9);
  for (const a of is.areas) for (const p of a.plots) {
    const c = Math.cos(p.ry), sn = Math.sin(p.ry);
    const [px, pz] = [p.x - is.x, p.z - is.z];
    for (let j = Math.max(0, Math.floor((pz - 9 - z0) / step)); j <= Math.min(nz - 1, (pz + 9 - z0) / step); j++) for (let i = Math.max(0, Math.floor((px - 9 - x0) / step)); i <= Math.min(nx - 1, (px + 9 - x0) / step); i++) {
      const dx = x0 + i * step - px, dz = z0 + j * step - pz;
      const far = Math.max(Math.abs(c * dx - sn * dz), Math.abs(sn * dx + c * dz)) - PLOT / 2;
      const q = j * nx + i;
      if (far < step * 1.05) low[q] = Math.min(low[q]!, p.y - 0.12);
    }
  }
  for (let q = 0; q < low.length; q++) if (low[q]! < 1e8) g.h[q] = low[q]!;
  kept.set(n, g);
  return g;
}
/** The ground if it has been worked out already. */
export const groundOf = (n: number): Ground | undefined => kept.get(n);
/** A value of the grid at a point on the island's own coordinates. */
function between(g: Ground, of: Float32Array, x: number, z: number): number {
  const u = clamp((x - g.x0) / g.step, 0, g.nx - 1.001);
  const v = clamp((z - g.z0) / g.step, 0, g.nz - 1.001);
  const i = Math.floor(u), j = Math.floor(v);
  const q = j * g.nx + i;
  const fu = u - i;
  const a = of[q]! + (of[q + 1]! - of[q]!) * fu, b = of[q + g.nx]! + (of[q + g.nx + 1]! - of[q + g.nx]!) * fu;
  return a + (b - a) * (v - j);
}
/** Height at a point on the island's own coordinates. */
export const heightAt = (g: Ground, x: number, z: number): number => between(g, g.h, x, z);
/** How far inside the coast a point lies: much quicker than asking the terrain again. */
export const landAt = (g: Ground, x: number, z: number): number => between(g, g.land, x, z);

const made = new WeakMap<Ground, Map<object, unknown>>();
/** Work on a ground is done once: whoever comes back to the map finds it ready. */
export function onceOn<T>(make: (g: Ground) => Generator<void, T>): (g: Ground) => Generator<void, T> {
  return function* (g) {
    let mine = made.get(g);
    if (!mine) made.set(g, (mine = new Map()));
    if (!mine.has(make)) mine.set(make, yield* make(g));
    return mine.get(make) as T;
  };
}
