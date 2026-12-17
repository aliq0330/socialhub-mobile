/**
 * Thick, round edges at the garment's openings. The fit keeps one sheet (the cloth's outer side), so a hem, a neck rib or a sleeve
 * end is a line with no thickness. Here the cloth's thickness is measured in the file (from its outer side to the inner side
 * next to the openings) and every opening gets a narrow strip that rolls round the edge by that thickness, the way a sewn hem is
 * folded.
 */
import { DoubleSide, Ray, Vector3 } from 'three';

import type { Body, Closest } from './body.ts';
import { garmentBvh, OPENING } from './layers.ts';
import { adjacency, rims, vertexNormals, type Mesh } from './mesh.ts';

/** Most rows of the strip round each edge: the roll at 60°, 120° and 180° (the inner side of the cloth); fewer where the
 * triangle limit leaves less room (2 rows: 90° and 180°, 1 row: a flat turn at 180°). */
export const EDGE_ROWS = 3;
/** Thickness used when the file has no inner side (a single sheet), and the range a measured one is kept in (m). */
export const THICKNESS = { fallback: 0.003, min: 0.0015, max: 0.008 } as const;
/** How far the roll's inner side stays off the skin, and the thinnest roll (m). */
const SKIN = 0.0015;
const MIN_ROLL = 0.001;
/** The edge itself is smoothed along its length first (a trimmed or reduced rim waves a little), each vertex moving at most this far (m). */
const RIM_SMOOTH = 0.004;
/** The strip's picture: the rows reach this far into the cloth's picture next to the edge (share of the edge triangle). */
const ROW_UV = 0.12;

/** Distance from the openings (rims at least `OPENING` long) along the edges, up to `reach` (Infinity beyond). */
export function openingDistance(m: Mesh, reach: number): Float64Array {
  const nv = m.pos.length / 3;
  const dist = new Float64Array(nv).fill(Infinity);
  const queue: number[] = [];
  for (const r of rims(m)) {
    if (r.perimeter < OPENING) continue;
    for (const v of r.verts) {
      dist[v] = 0;
      queue.push(v);
    }
  }
  const adj = adjacency(m);
  const P = m.pos;
  for (let qi = 0; qi < queue.length; qi += 1) {
    const v = queue[qi]!;
    for (let i = adj.start[v]!; i < adj.start[v + 1]!; i += 1) {
      const u = adj.list[i]!;
      const d = dist[v]! + Math.hypot(P[u * 3]! - P[v * 3]!, P[u * 3 + 1]! - P[v * 3 + 1]!, P[u * 3 + 2]! - P[v * 3 + 2]!);
      if (d < dist[u]! && d <= reach) {
        dist[u] = d;
        queue.push(u);
      }
    }
  }
  return dist;
}

/**
 * The cloth's thickness next to the openings: from the outer layer's vertices 3-20 mm from an opening, straight inwards to the
 * file's next surface (the inner side, or the hem's turn-up); the median, in [min, max]. null: the file has no inner side there.
 */
export function clothThickness(full: Mesh, outer: Mesh): number | null {
  const bvh = garmentBvh(full);
  const dist = openingDistance(outer, 0.02);
  const vn = vertexNormals(outer);
  const ray = new Ray(new Vector3(), new Vector3());
  const lift = 0.0003;
  const found: number[] = [];
  for (let v = 0; v < outer.pos.length / 3; v += 1) {
    if (!(dist[v]! >= 0.003 && dist[v]! <= 0.02)) continue;
    const nx = vn[v * 3]!, ny = vn[v * 3 + 1]!, nz = vn[v * 3 + 2]!;
    ray.origin.set(outer.pos[v * 3]! - nx * lift, outer.pos[v * 3 + 1]! - ny * lift, outer.pos[v * 3 + 2]! - nz * lift);
    ray.direction.set(-nx, -ny, -nz);
    const hits = bvh.raycast(ray, DoubleSide, 0, 0.015);
    let best = Infinity;
    for (const h of hits) best = Math.min(best, h.distance);
    if (Number.isFinite(best)) found.push(best + lift);
  }
  if (found.length < 20) return null;
  found.sort((a, b) => a - b);
  return Math.min(THICKNESS.max, Math.max(THICKNESS.min, found[found.length >> 1]!));
}

/**
 * Rolls every opening's edge round by `thickness`: the edge vertex `p` with the cloth's normal `n` and the direction `e` out of
 * the cloth across the edge; the roll is a half circle from `p` to `p - n·thickness` round the centre `p - n·thickness/2`. Where
 * the cloth is closer to the skin than that, the roll is thinner (its inner side 1.5 mm off the skin); the normals, directions and
 * thicknesses are smoothed along the edge. The picture of each row is taken a little
 * further into the cloth's picture next to the edge, so the roll shows the cloth's colour. The strip takes rows × 2 triangles
 * for each edge: as many rows (up to `EDGE_ROWS`) as fit in `room` triangles, none if not even one does. Returns the mesh with
 * the strips added.
 */
export function thickenEdges(m: Mesh, thickness: number, body: Body, room = Infinity): { mesh: Mesh; added: number; edges: number; rows: number } {
  const nv = m.pos.length / 3;
  const F = m.faces, P = m.pos;
  const nt = F.length / 3;
  // directed edges of the faces: a boundary edge is one whose reverse is in no face
  const dir = new Map<number, number>();
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) dir.set(F[t * 3 + k]! * nv + F[t * 3 + ((k + 1) % 3)]!, t * 3 + k);
  const openingVerts = new Uint8Array(nv);
  for (const r of rims(m)) if (r.perimeter >= OPENING) for (const v of r.verts) openingVerts[v] = 1;
  const boundary: number[] = [];
  for (const [key, corner] of dir) {
    const a = Math.floor(key / nv), b = key % nv;
    if (dir.has(b * nv + a) || !openingVerts[a] || !openingVerts[b]) continue;
    boundary.push(corner);
  }
  const R = Math.min(EDGE_ROWS, Math.floor(room / (boundary.length * 2)));
  if (!boundary.length || R < 1) return { mesh: m, added: 0, edges: boundary.length, rows: 0 };
  const vn = vertexNormals(m);
  // the direction out of the cloth across each edge, summed at its two vertices
  const out = new Float64Array(nv * 3);
  for (const corner of boundary) {
    const t = Math.floor(corner / 3), k = corner % 3;
    const a = F[corner]!, b = F[t * 3 + ((k + 1) % 3)]!, c = F[t * 3 + ((k + 2) % 3)]!;
    let dx = P[b * 3]! - P[a * 3]!, dy = P[b * 3 + 1]! - P[a * 3 + 1]!, dz = P[b * 3 + 2]! - P[a * 3 + 2]!;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    let ox = (P[a * 3]! + P[b * 3]!) / 2 - P[c * 3]!, oy = (P[a * 3 + 1]! + P[b * 3 + 1]!) / 2 - P[c * 3 + 1]!, oz = (P[a * 3 + 2]! + P[b * 3 + 2]!) / 2 - P[c * 3 + 2]!;
    const od = ox * dx + oy * dy + oz * dz;
    ox -= dx * od;
    oy -= dy * od;
    oz -= dz * od;
    const ol = Math.hypot(ox, oy, oz) || 1;
    for (const v of [a, b]) {
      out[v * 3] += ox / ol;
      out[v * 3 + 1] += oy / ol;
      out[v * 3 + 2] += oz / ol;
    }
  }
  // each edge vertex: the cloth's normal, the direction out across the edge and its roll's thickness, smoothed along the edge (the
  // rim of a reduced garment zigzags a little: unsmoothed, the roll would too)
  const nbr = new Map<number, number[]>();
  for (const corner of boundary) {
    const t = Math.floor(corner / 3), k = corner % 3;
    const a = F[corner]!, b = F[t * 3 + ((k + 1) % 3)]!;
    (nbr.get(a) ?? nbr.set(a, []).get(a)!).push(b);
    (nbr.get(b) ?? nbr.set(b, []).get(b)!).push(a);
  }
  const verts = [...nbr.keys()];
  // the edge's line, smoothed along the edge without shrinking a round opening (steps in and back out, Taubin's way): a vertex
  // at most RIM_SMOOTH from where it was
  const at = new Map<number, number[]>();
  for (const v of verts) at.set(v, [P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!]);
  for (let r = 0; r < 16; r += 1) {
    const step = r % 2 ? -0.53 : 0.5;
    const next = new Map<number, number[]>();
    for (const v of verts) {
      const ns = nbr.get(v)!;
      const q = at.get(v)!, o = [P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!];
      const s = [0, 0, 0];
      for (const u of ns) for (let i = 0; i < 3; i += 1) s[i] = s[i]! + at.get(u)![i]!;
      const d = [0, 1, 2].map((i) => q[i]! + (s[i]! / ns.length - q[i]!) * step - o[i]!);
      const dl = Math.hypot(d[0]!, d[1]!, d[2]!);
      const k = dl > RIM_SMOOTH ? RIM_SMOOTH / dl : 1;
      next.set(v, [o[0]! + d[0]! * k, o[1]! + d[1]! * k, o[2]! + d[2]! * k]);
    }
    for (const [v, q] of next) at.set(v, q);
  }
  const c: Closest = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, dist: 0, gap: 0, face: 0 };
  let frame = new Map<number, number[]>();
  for (const v of verts) {
    const nx = vn[v * 3]!, ny = vn[v * 3 + 1]!, nz = vn[v * 3 + 2]!;
    // where the cloth lies close to the skin (a neck rib), the roll gets thinner rather than pushed into the body
    const q = at.get(v)!;
    const gap = body.closest(q[0]!, q[1]!, q[2]!, c, 0.1) ? c.gap : thickness + SKIN;
    frame.set(v, [nx, ny, nz, out[v * 3]!, out[v * 3 + 1]!, out[v * 3 + 2]!, Math.max(MIN_ROLL, Math.min(thickness, gap - SKIN))]);
  }
  for (let r = 0; r < 4; r += 1) {
    const next = new Map<number, number[]>();
    for (const v of verts) {
      const f = frame.get(v)!.slice();
      const ns = nbr.get(v)!;
      for (const u of ns) {
        const g = frame.get(u)!;
        for (let i = 0; i < 7; i += 1) f[i] = f[i]! + g[i]!;
      }
      for (let i = 0; i < 7; i += 1) f[i] = f[i]! / (ns.length + 1);
      // the thickness only goes down by smoothing next to a thin place
      f[6] = Math.min(f[6]!, frame.get(v)![6]! * 1.25);
      next.set(v, f);
    }
    frame = next;
  }
  const rowOf = new Map<number, number>();
  const extra: number[] = [];
  const angles = Array.from({ length: R }, (_, i) => (Math.PI * (i + 1)) / R);
  for (const v of verts) {
    const f = frame.get(v)!;
    let nx = f[0]!, ny = f[1]!, nz = f[2]!;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    let ex = f[3]!, ey = f[4]!, ez = f[5]!;
    const en = ex * nx + ey * ny + ez * nz;
    ex -= nx * en;
    ey -= ny * en;
    ez -= nz * en;
    const el = Math.hypot(ex, ey, ez) || 1;
    ex /= el;
    ey /= el;
    ez /= el;
    const half = f[6]! / 2;
    const [px, py, pz] = at.get(v)! as [number, number, number];
    const cx = px - nx * half, cy = py - ny * half, cz = pz - nz * half;
    rowOf.set(v, nv + extra.length / 3);
    for (const a of angles) {
      const q = [cx + (nx * Math.cos(a) + ex * Math.sin(a)) * half, cy + (ny * Math.cos(a) + ey * Math.sin(a)) * half, cz + (nz * Math.cos(a) + ez * Math.sin(a)) * half];
      // the inner rows stay off the skin
      if (a > Math.PI / 2 && body.closest(q[0]!, q[1]!, q[2]!, c, 0.05) && c.gap < SKIN) {
        const push = SKIN - c.gap;
        q[0] = q[0]! + c.nx * push;
        q[1] = q[1]! + c.ny * push;
        q[2] = q[2]! + c.nz * push;
      }
      extra.push(q[0]!, q[1]!, q[2]!);
    }
  }
  const faces = new Uint32Array(F.length + boundary.length * R * 6);
  faces.set(F);
  const uv = m.uv ? new Float32Array(faces.length * 2) : null;
  if (uv && m.uv) uv.set(m.uv);
  // the way into the cloth's picture, averaged at each edge vertex (per picture point: a vertex on a picture seam has two), so
  // the strips of two edges share their corners' picture points and the garment file shares their vertices
  const into = new Map<string, number[]>();
  const keyOf = (v: number, u: number, w: number): string => `${v}:${Math.round(u * 1e5)}:${Math.round(w * 1e5)}`;
  if (m.uv) {
    for (const corner of boundary) {
      const t = Math.floor(corner / 3), k = corner % 3;
      const c0 = t * 3 + k, c1 = t * 3 + ((k + 1) % 3), c2 = t * 3 + ((k + 2) % 3);
      const gu = m.uv[c2 * 2]! - (m.uv[c0 * 2]! + m.uv[c1 * 2]!) / 2, gv = m.uv[c2 * 2 + 1]! - (m.uv[c0 * 2 + 1]! + m.uv[c1 * 2 + 1]!) / 2;
      for (const cc of [c0, c1]) {
        const key = keyOf(F[cc]!, m.uv[cc * 2]!, m.uv[cc * 2 + 1]!);
        const g = into.get(key) ?? into.set(key, [0, 0, 0]).get(key)!;
        g[0] += gu;
        g[1] += gv;
        g[2] += 1;
      }
    }
  }
  let f = F.length;
  for (const corner of boundary) {
    const t = Math.floor(corner / 3), k = corner % 3;
    const ka = k, kb = (k + 1) % 3;
    const a = F[t * 3 + ka]!, b = F[t * 3 + kb]!;
    const ra = rowOf.get(a)!, rb = rowOf.get(b)!;
    // corner UVs of the edge and the way into the cloth's picture at each end
    let ua = 0, va = 0, ub = 0, vb = 0, ga = [0, 0, 1], gb = [0, 0, 1];
    if (m.uv) {
      ua = m.uv[(t * 3 + ka) * 2]!;
      va = m.uv[(t * 3 + ka) * 2 + 1]!;
      ub = m.uv[(t * 3 + kb) * 2]!;
      vb = m.uv[(t * 3 + kb) * 2 + 1]!;
      ga = into.get(keyOf(a, ua, va))!;
      gb = into.get(keyOf(b, ub, vb))!;
    }
    const gau = ga[0]! / ga[2]!, gav = ga[1]! / ga[2]!, gbu = gb[0]! / gb[2]!, gbv = gb[1]! / gb[2]!;
    for (let i = 0; i < R; i += 1) {
      // the row before (the edge itself first) and this row; the winding goes on from the face across the edge (b -> a)
      const a0 = i === 0 ? a : ra + i - 1, b0 = i === 0 ? b : rb + i - 1;
      const a1 = ra + i, b1 = rb + i;
      const s0 = (ROW_UV * i) / R, s1 = (ROW_UV * (i + 1)) / R;
      faces.set([b0, a0, a1, b0, a1, b1], f);
      if (uv) {
        const A0 = [ua + gau * s0, va + gav * s0], B0 = [ub + gbu * s0, vb + gbv * s0], A1 = [ua + gau * s1, va + gav * s1], B1 = [ub + gbu * s1, vb + gbv * s1];
        uv.set([...B0, ...A0, ...A1, ...B0, ...A1, ...B1], f * 2);
      }
      f += 6;
    }
  }
  const pos = new Float64Array(P.length + extra.length);
  pos.set(P);
  for (const [v, q] of at) pos.set(q, v * 3);
  pos.set(extra, P.length);
  return { mesh: { pos, faces, uv }, added: boundary.length * R * 2, edges: boundary.length, rows: R };
}
