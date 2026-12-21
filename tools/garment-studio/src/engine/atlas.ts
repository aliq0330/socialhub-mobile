/**
 * The garment's own picture layout (a UV atlas): every triangle gets its own place in the picture, none shares it with another.
 * Needed because many garment files have UVs that do not: a tileable fabric laid on by projection (front and back, inside and
 * outside on the same spot), or no UVs at all. Into such UVs nothing can be written that belongs to one place of the garment
 * (the stitches, the ribbing); into the atlas it can (`bakeAtlas` in bake.ts).
 *
 * Charts are grown over the surface while the triangles face within a cone of the chart's mean direction, then laid flat by
 * projection on that direction (no triangle can turn over: every one faces within the cone), checked for overlap (split in two
 * when a chart folds over itself), turned along their long axis and packed in rows, all at one scale so a centimetre of cloth gets
 * the same number of texels everywhere.
 */
import { type Mesh } from './mesh.ts';

export interface Atlas {
  /** uv per triangle corner */
  uv: Float32Array;
  /** chart of each triangle */
  chart: Int32Array;
  charts: number;
  /** share of the picture the charts cover */
  fill: number;
}

const COS_CONE = Math.cos((50 * Math.PI) / 180);
const COS_KEEP = Math.cos((70 * Math.PI) / 180);
const COS_CREASE = Math.cos((60 * Math.PI) / 180);

type V3 = [number, number, number];

function faceData(m: Mesh): { n: Float64Array; area: Float64Array } {
  const nt = m.faces.length / 3;
  const n = new Float64Array(nt * 3);
  const area = new Float64Array(nt);
  const p = m.pos, f = m.faces;
  for (let t = 0; t < nt; t += 1) {
    const a = f[t * 3]! * 3, b = f[t * 3 + 1]! * 3, c = f[t * 3 + 2]! * 3;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    area[t] = l / 2;
    if (l > 0) {
      n[t * 3] = x / l;
      n[t * 3 + 1] = y / l;
      n[t * 3 + 2] = z / l;
    }
  }
  return { n, area };
}

/** Triangles across each edge (by shared vertices). */
function faceNeighbours(m: Mesh): Int32Array {
  const nt = m.faces.length / 3;
  const nb = new Int32Array(nt * 3).fill(-1);
  const edges = new Map<number, number>();
  const nv = m.pos.length / 3;
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) {
    const a = m.faces[t * 3 + k]!, b = m.faces[t * 3 + ((k + 1) % 3)]!;
    const key = a < b ? a * nv + b : b * nv + a;
    const o = edges.get(key);
    if (o === undefined) edges.set(key, t * 3 + k);
    else if (o >= 0) {
      const ot = Math.floor(o / 3);
      nb[t * 3 + k] = ot;
      nb[o] = t;
      edges.set(key, -1);
    }
  }
  return nb;
}

/** A binary heap of (priority, value), largest priority first. */
class Heap {
  private p: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.v.length;
  }
  push(pr: number, val: number): void {
    const p = this.p, v = this.v;
    p.push(pr);
    v.push(val);
    let i = v.length - 1;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (p[j]! >= p[i]!) break;
      [p[i], p[j]] = [p[j]!, p[i]!];
      [v[i], v[j]] = [v[j]!, v[i]!];
      i = j;
    }
  }
  pop(): number {
    const p = this.p, v = this.v;
    const top = v[0]!;
    const lp = p.pop()!, lv = v.pop()!;
    if (v.length) {
      p[0] = lp;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < v.length && p[l]! > p[m]!) m = l;
        if (r < v.length && p[r]! > p[m]!) m = r;
        if (m === i) break;
        [p[i], p[m]] = [p[m]!, p[i]!];
        [v[i], v[m]] = [v[m]!, v[i]!];
        i = m;
      }
    }
    return top;
  }
}

function basis(N: V3): [V3, V3] {
  // a chart of zero-area triangles has no direction (their normals are 0): any plane lays them flat
  if (!(Math.hypot(...N) > 1e-12)) N = [0, 0, 1];
  const a: V3 = Math.abs(N[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let t1: V3 = [a[1] * N[2] - a[2] * N[1], a[2] * N[0] - a[0] * N[2], a[0] * N[1] - a[1] * N[0]];
  const l = Math.hypot(...t1);
  t1 = [t1[0] / l, t1[1] / l, t1[2] / l];
  const t2: V3 = [N[1] * t1[2] - N[2] * t1[1], N[2] * t1[0] - N[0] * t1[2], N[0] * t1[1] - N[1] * t1[0]];
  // t1 x t2 = N: a triangle facing N keeps a positive area in the picture
  return [t1, t2];
}

interface Chart {
  faces: number[];
  /** 2D corner positions (6 per face, same order as `faces`), in metres */
  xy: Float64Array;
  w: number;
  h: number;
}

/** True when two of the chart's triangles cover the same spot (a chart folded over itself in projection). */
function overlaps(xy: Float64Array): boolean {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    minX = Math.min(minX, xy[i]!);
    maxX = Math.max(maxX, xy[i]!);
    minY = Math.min(minY, xy[i + 1]!);
    maxY = Math.max(maxY, xy[i + 1]!);
  }
  const nt = xy.length / 6;
  const span = Math.max(maxX - minX, maxY - minY);
  if (!(span > 0)) return false;
  const G = Math.min(256, Math.max(16, Math.ceil(Math.sqrt(nt) * 6)));
  const cell = span / G;
  const grid = new Int32Array((G + 2) * (G + 2)).fill(-1);
  for (let t = 0; t < nt; t += 1) {
    const o = t * 6;
    const x0 = (xy[o]! - minX) / cell, y0 = (xy[o + 1]! - minY) / cell;
    const x1 = (xy[o + 2]! - minX) / cell, y1 = (xy[o + 3]! - minY) / cell;
    const x2 = (xy[o + 4]! - minX) / cell, y2 = (xy[o + 5]! - minY) / cell;
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), i1 = Math.min(G, Math.floor(Math.max(x0, x1, x2) - 0.5));
    const j0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), j1 = Math.min(G, Math.floor(Math.max(y0, y1, y2) - 0.5));
    for (let j = j0; j <= j1; j += 1) for (let i = i0; i <= i1; i += 1) {
      const px = i + 0.5, py = j + 0.5;
      const w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / area;
      const w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / area;
      // strictly inside (edges shared by neighbours are not overlaps)
      if (w1 <= 1e-6 || w2 <= 1e-6 || 1 - w1 - w2 <= 1e-6) continue;
      const k = j * (G + 2) + i;
      if (grid[k]! >= 0 && grid[k] !== t) return true;
      grid[k] = t;
    }
  }
  return false;
}

/** Lays the faces flat along their mean direction; splits the set in two (by the long axis) while it folds over itself. */
function flatten(m: Mesh, fn: Float64Array, area: Float64Array, faces: number[], out: Chart[], depth = 0): void {
  const N: V3 = [0, 0, 0];
  for (const t of faces) for (let k = 0; k < 3; k += 1) N[k] += fn[t * 3 + k]! * area[t]!;
  const l = Math.hypot(...N) || 1;
  N[0] /= l;
  N[1] /= l;
  N[2] /= l;
  const [t1, t2] = basis(N);
  const xy = new Float64Array(faces.length * 6);
  faces.forEach((t, i) => {
    for (let k = 0; k < 3; k += 1) {
      const v = m.faces[t * 3 + k]! * 3;
      const x = m.pos[v]!, y = m.pos[v + 1]!, z = m.pos[v + 2]!;
      xy[i * 6 + k * 2] = x * t1[0] + y * t1[1] + z * t1[2];
      xy[i * 6 + k * 2 + 1] = x * t2[0] + y * t2[1] + z * t2[2];
    }
  });
  if (faces.length > 1 && depth < 12 && overlaps(xy)) {
    // split along the chart's longest direction in the picture
    let mx = 0, my = 0;
    for (let i = 0; i < xy.length; i += 2) {
      mx += xy[i]!;
      my += xy[i + 1]!;
    }
    mx /= xy.length / 2;
    my /= xy.length / 2;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < xy.length; i += 2) {
      const dx = xy[i]! - mx, dy = xy[i + 1]! - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const ax = Math.cos(ang), ay = Math.sin(ang);
    const a: number[] = [], b: number[] = [];
    faces.forEach((t, i) => {
      const cx = (xy[i * 6]! + xy[i * 6 + 2]! + xy[i * 6 + 4]!) / 3, cy = (xy[i * 6 + 1]! + xy[i * 6 + 3]! + xy[i * 6 + 5]!) / 3;
      ((cx - mx) * ax + (cy - my) * ay < 0 ? a : b).push(t);
    });
    if (a.length && b.length) {
      flatten(m, fn, area, a, out, depth + 1);
      flatten(m, fn, area, b, out, depth + 1);
      return;
    }
  }
  // turn the chart along its long axis (tighter rows), then move it to the origin
  let mx = 0, my = 0;
  for (let i = 0; i < xy.length; i += 2) {
    mx += xy[i]!;
    my += xy[i + 1]!;
  }
  mx /= xy.length / 2;
  my /= xy.length / 2;
  let sxx = 0, syy = 0, sxy = 0;
  for (let i = 0; i < xy.length; i += 2) {
    const dx = xy[i]! - mx, dy = xy[i + 1]! - my;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }
  const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const c = Math.cos(-ang), s = Math.sin(-ang);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    const x = xy[i]! - mx, y = xy[i + 1]! - my;
    // a rotation keeps the orientation of every triangle
    xy[i] = x * c - y * s;
    xy[i + 1] = x * s + y * c;
    minX = Math.min(minX, xy[i]!);
    maxX = Math.max(maxX, xy[i]!);
    minY = Math.min(minY, xy[i + 1]!);
    maxY = Math.max(maxY, xy[i + 1]!);
  }
  for (let i = 0; i < xy.length; i += 2) {
    xy[i] = xy[i]! - minX;
    xy[i + 1] = xy[i + 1]! - minY;
  }
  out.push({ faces, xy, w: maxX - minX, h: maxY - minY });
}

/** Rows of charts (tallest first) at scale `s` with `pad` between them; the offsets, or null when they do not fit in 1 x 1. */
function shelfPack(charts: Chart[], s: number, pad: number): Array<[number, number]> | null {
  const at: Array<[number, number]> = new Array(charts.length);
  let x = pad, y = pad, rowH = 0;
  for (let i = 0; i < charts.length; i += 1) {
    const c = charts[i]!;
    const w = c.w * s, h = c.h * s;
    if (w + 2 * pad > 1) return null;
    if (x + w + pad > 1) {
      y += rowH + pad;
      x = pad;
      rowH = 0;
    }
    if (y + h + pad > 1) return null;
    at[i] = [x, y];
    x += w + pad;
    rowH = Math.max(rowH, h);
  }
  return at;
}

/** The atlas of a garment surface (welded triangles, any units). `pad` is the gap between charts in picture units. */
export function makeAtlas(m: Mesh, pad = 8 / 1024): Atlas {
  const nt = m.faces.length / 3;
  const { n: fn, area } = faceData(m);
  const nb = faceNeighbours(m);
  const owner = new Int32Array(nt).fill(-1);
  const groups: number[][] = [];
  // seeds: largest triangles first (big flat areas become big charts)
  const order = Array.from({ length: nt }, (_, t) => t).sort((a, b) => area[b]! - area[a]!);
  const grow = (seed: number): void => {
    const g = groups.length;
    const faces: number[] = [];
    const N: V3 = [0, 0, 0];
    const heap = new Heap();
    owner[seed] = g;
    heap.push(1, seed);
    const queued = new Set<number>([seed]);
    while (heap.size) {
      const t = heap.pop();
      const nx = N[0], ny = N[1], nz = N[2];
      const nl = Math.hypot(nx, ny, nz);
      if (faces.length && nl > 0) {
        const d = (fn[t * 3]! * nx + fn[t * 3 + 1]! * ny + fn[t * 3 + 2]! * nz) / nl;
        if (d < COS_CONE) {
          owner[t] = -1;
          queued.delete(t);
          continue;
        }
      }
      owner[t] = g;
      faces.push(t);
      for (let k = 0; k < 3; k += 1) N[k] += fn[t * 3 + k]! * area[t]!;
      const l = Math.hypot(...N) || 1;
      for (let k = 0; k < 3; k += 1) {
        const u = nb[t * 3 + k]!;
        if (u < 0 || owner[u] !== -1 || queued.has(u)) continue;
        // no growth across a sharp crease
        if (fn[t * 3]! * fn[u * 3]! + fn[t * 3 + 1]! * fn[u * 3 + 1]! + fn[t * 3 + 2]! * fn[u * 3 + 2]! < COS_CREASE) continue;
        const d = (fn[u * 3]! * N[0] + fn[u * 3 + 1]! * N[1] + fn[u * 3 + 2]! * N[2]) / l;
        if (d < COS_CONE) continue;
        queued.add(u);
        owner[u] = -2;
        heap.push(d, u);
      }
    }
    for (const t of queued) if (owner[t] === -2) owner[t] = -1;
    // the mean direction moved while the chart grew: triangles now too far from it start charts of their own
    const l = Math.hypot(...N) || 1;
    const kept = faces.filter((t) => {
      const d = (fn[t * 3]! * N[0] + fn[t * 3 + 1]! * N[1] + fn[t * 3 + 2]! * N[2]) / l;
      if (d >= COS_KEEP || faces.length === 1) return true;
      owner[t] = -1;
      return false;
    });
    groups.push(kept.length ? kept : [seed]);
    if (!kept.length) owner[seed] = g;
  };
  // triangles let go by a chart (too far from its final direction) start new charts, until every triangle has one
  for (;;) {
    let any = false;
    for (const seed of order) {
      if (owner[seed] !== -1) continue;
      any = true;
      grow(seed);
    }
    if (!any) break;
  }
  const charts: Chart[] = [];
  for (const g of groups) if (g.length) flatten(m, fn, area, g, charts);
  charts.sort((a, b) => b.h - a.h);
  // the largest scale that fits (binary search)
  let total = 0;
  for (const c of charts) total += (c.w + 1e-9) * (c.h + 1e-9);
  let lo = 0, hi = 1 / Math.sqrt(total);
  while (hi < 1e9 && shelfPack(charts, hi, pad)) hi *= 1.5;
  for (let i = 0; i < 40; i += 1) {
    const mid = (lo + hi) / 2;
    if (shelfPack(charts, mid, pad)) lo = mid;
    else hi = mid;
  }
  const at = shelfPack(charts, lo, pad)!;
  const uv = new Float32Array(nt * 6);
  const chart = new Int32Array(nt);
  let used = 0;
  charts.forEach((c, ci) => {
    const [ox, oy] = at[ci]!;
    used += c.w * c.h * lo * lo;
    c.faces.forEach((t, i) => {
      chart[t] = ci;
      for (let k = 0; k < 6; k += 2) {
        uv[t * 6 + k] = ox + c.xy[i * 6 + k]! * lo;
        uv[t * 6 + k + 1] = oy + c.xy[i * 6 + k + 1]! * lo;
      }
    });
  });
  return { uv, chart, charts: charts.length, fill: used };
}
