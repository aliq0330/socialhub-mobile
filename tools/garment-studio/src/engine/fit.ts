/**
 * Laying the placed cloth on the body: every vertex moves to its clearance above the skin (more towards the lower edge, and the
 * garment's own distance kept by `looseness`), the surface is smoothed, the openings' outlines are evened out, nothing is left
 * inside the body and no triangle is left folded over. Then the cuts (hem, sleeves, legs, straight openings), the drape of a loose
 * top, the relaxing of the last folds and the owner's brush strokes.
 *
 * Nearest-point queries on the body are the cost: each vertex's nearest body point and normal is kept between rounds (moves within
 * a round are small, so the tangent plane stands in for the surface) and asked again once per round.
 */
import type { Body, Closest } from './body.ts';
import { adjacency, boundaryEdges, compact, dropSmallParts, faceNormals, filterFaces, pca, percentile, rims, vertexNormals, type Adjacency, type Mesh } from './mesh.ts';
import type { FitParams, Slot, Stroke } from './params.ts';

const SNAP_R = 0.09;

/** Per vertex: nearest body point, its normal and the signed gap. */
export class Nearest {
  q: Float64Array;
  n: Float64Array;
  gap: Float64Array;
  dist: Float64Array;
  private c: Closest = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, dist: 0, gap: 0, face: 0 };
  private body: Body;
  constructor(body: Body, nv: number) {
    this.body = body;
    this.q = new Float64Array(nv * 3);
    this.n = new Float64Array(nv * 3);
    this.gap = new Float64Array(nv);
    this.dist = new Float64Array(nv);
  }
  update(p: Float64Array, only?: Iterable<number>): void {
    const nv = p.length / 3;
    const it = only ?? { [Symbol.iterator]: function* () { for (let v = 0; v < nv; v += 1) yield v; } };
    for (const v of it) {
      const r = this.body.closest(p[v * 3]!, p[v * 3 + 1]!, p[v * 3 + 2]!, this.c, 2 * SNAP_R);
      if (!r) {
        this.dist[v] = Infinity;
        this.gap[v] = Infinity;
        continue;
      }
      this.q[v * 3] = r.x;
      this.q[v * 3 + 1] = r.y;
      this.q[v * 3 + 2] = r.z;
      this.n[v * 3] = r.nx;
      this.n[v * 3 + 1] = r.ny;
      this.n[v * 3 + 2] = r.nz;
      this.dist[v] = r.dist;
      this.gap[v] = r.gap;
    }
  }
  /** gap of a moved vertex, on the kept tangent plane */
  planeGap(p: Float64Array, v: number): number {
    if (!Number.isFinite(this.dist[v]!)) return Infinity;
    return (p[v * 3]! - this.q[v * 3]!) * this.n[v * 3]! + (p[v * 3 + 1]! - this.q[v * 3 + 1]!) * this.n[v * 3 + 1]! + (p[v * 3 + 2]! - this.q[v * 3 + 2]!) * this.n[v * 3 + 2]!;
  }
}

/** Clearance wanted at a height: the ease, plus `hemEase` growing towards the lower edge. */
export function clearanceAt(slot: Slot, body: Body, prm: FitParams, y: number): number {
  const lm = body.lm;
  if (slot === 'top') return prm.ease + Math.min(1, Math.max(0, (lm.waistY + 0.05 - y) / 0.28)) * prm.hemEase;
  if (slot === 'bottom') return prm.ease + Math.min(1, Math.max(0, (lm.kneeY - y) / (lm.kneeY - lm.ankleY))) * prm.hemEase;
  return prm.ease;
}

function rimNeighbours(m: Mesh): Map<number, number[]> {
  const out = new Map<number, Set<number>>();
  for (const [u, v] of boundaryEdges(m)) {
    if (!out.has(u)) out.set(u, new Set());
    if (!out.has(v)) out.set(v, new Set());
    out.get(u)!.add(v);
    out.get(v)!.add(u);
  }
  return new Map([...out].map(([k, s]) => [k, [...s]]));
}

/** Folded triangles: they face into the body (against the body normals at their corners) or have no area. */
export function folded(p: Float64Array, faces: Uint32Array, near: Nearest): Uint8Array {
  const m = { pos: p, faces, uv: null };
  const fn = faceNormals(m);
  const out = new Uint8Array(faces.length / 3);
  for (let t = 0; t < faces.length; t += 3) {
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < 3; k += 1) {
      const v = faces[t + k]!;
      nx += near.n[v * 3]!;
      ny += near.n[v * 3 + 1]!;
      nz += near.n[v * 3 + 2]!;
    }
    const a = Math.hypot(fn[t]!, fn[t + 1]!, fn[t + 2]!);
    const nl = Math.hypot(nx, ny, nz) || 1;
    const facing = (fn[t]! * nx + fn[t + 1]! * ny + fn[t + 2]! * nz) / (nl * Math.max(a, 1e-12));
    out[t / 3] = facing < 0.05 || a < 2e-9 ? 1 : 0;
  }
  return out;
}

function laplace(p: Float64Array, adj: Adjacency, v: number, out: number[]): void {
  const s = adj.start[v]!, e = adj.start[v + 1]!;
  out[0] = out[1] = out[2] = 0;
  if (e === s) {
    out[0] = p[v * 3]!;
    out[1] = p[v * 3 + 1]!;
    out[2] = p[v * 3 + 2]!;
    return;
  }
  for (let i = s; i < e; i += 1) {
    const u = adj.list[i]!;
    out[0] += p[u * 3]!;
    out[1] += p[u * 3 + 1]!;
    out[2] += p[u * 3 + 2]!;
  }
  const n = e - s;
  out[0] /= n;
  out[1] /= n;
  out[2] /= n;
}

/** Moves vertices that are closer to the skin than `want(v)` out along the body normal (on the kept tangent planes). */
function pushOut(p: Float64Array, near: Nearest, want: (v: number) => number, factor = 0.9, verts?: Iterable<number>): void {
  const nv = p.length / 3;
  const it = verts ?? { [Symbol.iterator]: function* () { for (let v = 0; v < nv; v += 1) yield v; } };
  for (const v of it) {
    const g = near.planeGap(p, v);
    const e = want(v);
    if (g < e * factor) {
      const d = e - g;
      p[v * 3] = p[v * 3]! + near.n[v * 3]! * d;
      p[v * 3 + 1] = p[v * 3 + 1]! + near.n[v * 3 + 1]! * d;
      p[v * 3 + 2] = p[v * 3 + 2]! + near.n[v * 3 + 2]! * d;
    }
  }
}

export interface ConformReport {
  foldedLeft: number;
}

/** Tops and trousers: the cloth onto the skin (see the file's comment). Returns new positions. */
export function conform(m: Mesh, body: Body, slot: Slot, prm: FitParams, onRound?: (f: number) => void): { pos: Float64Array; near: Nearest; report: ConformReport } {
  const nv = m.pos.length / 3;
  const adj = adjacency(m);
  const rimNb = rimNeighbours(m);
  const near = new Nearest(body, nv);
  let p = m.pos.slice();
  near.update(p);
  // each vertex's wanted clearance: the ease (+ hem), and part of the garment's own stand-off kept by looseness
  const want = new Float64Array(nv);
  for (let v = 0; v < nv; v += 1) {
    const c = clearanceAt(slot, body, prm, p[v * 3 + 1]!);
    const own = Number.isFinite(near.gap[v]!) ? Math.max(0, near.gap[v]! - c) : 0;
    want[v] = Math.min(SNAP_R, c + prm.looseness * own);
  }
  // the garment's own stand-off is noisy (its wrinkles): the wanted clearance is spread over the surface, so neighbours agree
  for (let r = 0; r < 20; r += 1) {
    const w2 = want.slice();
    for (let v = 0; v < nv; v += 1) {
      const a = adj.start[v]!, b = adj.start[v + 1]!;
      if (a === b) continue;
      let sum = 0;
      for (let i = a; i < b; i += 1) sum += want[adj.list[i]!]!;
      w2[v] = 0.5 * want[v]! + 0.5 * (sum / (b - a));
    }
    want.set(w2);
  }
  const wantOf = (v: number) => want[v]!;
  // edges: their lengths as placed are the cloth's rest lengths
  const edges: number[] = [];
  for (let v = 0; v < nv; v += 1) for (let i = adj.start[v]!; i < adj.start[v + 1]!; i += 1) {
    const u = adj.list[i]!;
    if (u > v) edges.push(v, u);
  }
  const ne = edges.length / 2;
  const rest = new Float64Array(ne);
  for (let e = 0; e < ne; e += 1) {
    const a2 = edges[e * 2]!, b2 = edges[e * 2 + 1]!;
    rest[e] = Math.hypot(p[a2 * 3]! - p[b2 * 3]!, p[a2 * 3 + 1]! - p[b2 * 3 + 1]!, p[a2 * 3 + 2]! - p[b2 * 3 + 2]!);
  }
  // the cloth is drawn onto the body a little at a time (attraction towards its wanted clearance), smoothed (a stand-in for the
  // cloth's bending stiffness) and kept from shrinking along its own surface (an edge may shorten to 88% of its rest length, no
  // more): where a wide sleeve or a loose back has more cloth than the body has room for, the cloth stands off in smooth folds
  // instead of folding over itself
  const tmp = [0, 0, 0];
  const rounds = Math.max(12, Math.round(prm.smooth) * 3);
  const minRatio = 0.88, maxRatio = 1.12;
  for (let r = 0; r < rounds; r += 1) {
    near.update(p);
    // the last rounds only smooth and keep the cloth off the skin: the cloth bridges the body's small hollows (the lines of the
    // muscles, the spine) instead of being pulled into them
    const pull = r < rounds - 8 ? 0.35 : 0;
    for (let v = 0; v < nv; v += 1) {
      const d = near.dist[v]!;
      if (!Number.isFinite(d)) continue;
      const w = Math.min(1, Math.max(0, (1.6 * SNAP_R - d) / (0.6 * SNAP_R))) * pull;
      if (w <= 0) continue;
      const e = want[v]!;
      const g = near.planeGap(p, v);
      if (g <= e) continue;
      for (let k = 0; k < 3; k += 1) p[v * 3 + k] = p[v * 3 + k]! - near.n[v * 3 + k]! * (g - e) * w;
    }
    const q = p.slice();
    for (let v = 0; v < nv; v += 1) {
      laplace(p, adj, v, tmp);
      for (let k = 0; k < 3; k += 1) q[v * 3 + k] = 0.55 * p[v * 3 + k]! + 0.45 * tmp[k]!;
    }
    // the openings' outlines (the visible edge of the garment) are evened out along the edge
    for (const [v, ns] of rimNb) {
      if (ns.length < 2) continue;
      for (let k = 0; k < 3; k += 1) q[v * 3 + k] = 0.5 * q[v * 3 + k]! + 0.5 * ((p[ns[0]! * 3 + k]! + p[ns[1]! * 3 + k]!) / 2);
    }
    p = q;
    for (let pass = 0; pass < 3; pass += 1) {
      for (let e = 0; e < ne; e += 1) {
        const a2 = edges[e * 2]!, b2 = edges[e * 2 + 1]!;
        const dx = p[b2 * 3]! - p[a2 * 3]!, dy = p[b2 * 3 + 1]! - p[a2 * 3 + 1]!, dz = p[b2 * 3 + 2]! - p[a2 * 3 + 2]!;
        const l = Math.hypot(dx, dy, dz);
        if (l < 1e-9) continue;
        const lo = rest[e]! * minRatio, hi = rest[e]! * maxRatio;
        const target = l < lo ? lo : l > hi ? hi : l;
        if (target === l) continue;
        const f = ((l - target) / l) * 0.5;
        p[a2 * 3] = p[a2 * 3]! + dx * f;
        p[a2 * 3 + 1] = p[a2 * 3 + 1]! + dy * f;
        p[a2 * 3 + 2] = p[a2 * 3 + 2]! + dz * f;
        p[b2 * 3] = p[b2 * 3]! - dx * f;
        p[b2 * 3 + 1] = p[b2 * 3 + 1]! - dy * f;
        p[b2 * 3 + 2] = p[b2 * 3 + 2]! - dz * f;
      }
    }
    pushOut(p, near, wantOf, 1);
    onRound?.((r + 1) / (rounds + 2));
  }
  // the outline once more, on its own (decimation leaves small waves on hem, cuffs and neckline)
  const rimVerts = [...rimNb.keys()];
  for (let r = 0; r < 25; r += 1) {
    const q = p.slice();
    for (const v of rimVerts) {
      const ns = rimNb.get(v)!;
      if (ns.length < 2) continue;
      for (let k = 0; k < 3; k += 1) q[v * 3 + k] = 0.2 * p[v * 3 + k]! + 0.8 * ((p[ns[0]! * 3 + k]! + p[ns[1]! * 3 + k]!) / 2);
    }
    p = q;
    if (r % 8 === 7) near.update(p, rimVerts);
    pushOut(p, near, wantOf, 0.9, rimVerts);
  }
  near.update(p);
  pushOut(p, near, wantOf);
  const left = untangle(p, m.faces, adj, near, wantOf);
  onRound?.(1);
  return { pos: p, near, report: { foldedLeft: left } };
}

/** Relaxes the corners of folded triangles towards their neighbours until the cloth faces outwards everywhere. */
export function untangle(p: Float64Array, faces: Uint32Array, adj: Adjacency, near: Nearest, want: (v: number) => number, rounds = 60): number {
  const tmp = [0, 0, 0];
  for (let r = 0; r < rounds; r += 1) {
    if (r % 6 === 0) near.update(p);
    const bad = folded(p, faces, near);
    let verts = new Set<number>();
    bad.forEach((b, t) => {
      if (b) for (let k = 0; k < 3; k += 1) verts.add(faces[t * 3 + k]!);
    });
    if (!verts.size) return 0;
    // widen the area a little each round so stubborn folds get room to open
    if (r > 10) {
      const wider = new Set(verts);
      for (const v of verts) for (let i = adj.start[v]!; i < adj.start[v + 1]!; i += 1) wider.add(adj.list[i]!);
      verts = wider;
    }
    const q = p.slice();
    for (const v of verts) {
      laplace(p, adj, v, tmp);
      q[v * 3] = tmp[0]!;
      q[v * 3 + 1] = tmp[1]!;
      q[v * 3 + 2] = tmp[2]!;
    }
    p.set(q);
    near.update(p, verts);
    pushOut(p, near, want, 0.9, verts);
  }
  near.update(p);
  return folded(p, faces, near).reduce((a, b) => a + b, 0);
}

/** Shoes and hair keep their shape: only what lies inside the body (or closer than the ease) moves out, the move spread smoothly. */
/**
 * A solid piece (shoes, hair) keeps its shape: its outer surface is moved out of the body as a whole patch (the move spread to the
 * neighbours, so no dents). Its inner surface (a shoe's foot hollow, the inside of a wig, facing the body) is not pushed through
 * the outer wall: whatever of it ends up inside the body is dropped, it can never be seen there.
 */
export function pushOutRigid(m: Mesh, body: Body, ease: number): { mesh: Mesh; moved: number; dropped: number } {
  const p = m.pos.slice();
  const nv = p.length / 3;
  const adj = adjacency(m);
  const near = new Nearest(body, nv);
  near.update(p);
  const vn = vertexNormals(m);
  const inner = new Uint8Array(nv);
  for (let v = 0; v < nv; v += 1) {
    const dot = vn[v * 3]! * near.n[v * 3]! + vn[v * 3 + 1]! * near.n[v * 3 + 1]! + vn[v * 3 + 2]! * near.n[v * 3 + 2]!;
    // facing the body near it, or already inside it without facing clearly away (the lip of a hollow the ankle passes through)
    if ((dot < -0.2 && near.gap[v]! < 0.03) || (dot < 0.35 && near.gap[v]! < 0)) inner[v] = 1;
  }
  let moved = 0;
  for (let round = 0; round < 4; round += 1) {
    if (round) near.update(p);
    const d = new Float64Array(nv * 3);
    let any = false;
    for (let v = 0; v < nv; v += 1) {
      if (inner[v]) continue;
      const g = near.gap[v]!;
      if (!Number.isFinite(g) || g >= ease) continue;
      const k = ease - g;
      d[v * 3] = near.n[v * 3]! * k;
      d[v * 3 + 1] = near.n[v * 3 + 1]! * k;
      d[v * 3 + 2] = near.n[v * 3 + 2]! * k;
      any = true;
      if (round === 0) moved += 1;
    }
    if (!any) break;
    // spread the move to the neighbours (no dents), never lowering a vertex's own move
    for (let s = 0; s < 6; s += 1) {
      const e = d.slice();
      for (let v = 0; v < nv; v += 1) {
        if (inner[v]) continue;
        const a = adj.start[v]!, b = adj.start[v + 1]!;
        if (a === b) continue;
        let x = 0, y = 0, z = 0;
        for (let i = a; i < b; i += 1) {
          const u = adj.list[i]!;
          x += d[u * 3]!;
          y += d[u * 3 + 1]!;
          z += d[u * 3 + 2]!;
        }
        const n = b - a;
        const mx = (d[v * 3]! + x / n) / 2, my = (d[v * 3 + 1]! + y / n) / 2, mz = (d[v * 3 + 2]! + z / n) / 2;
        if (mx * mx + my * my + mz * mz > d[v * 3]! ** 2 + d[v * 3 + 1]! ** 2 + d[v * 3 + 2]! ** 2) {
          e[v * 3] = mx;
          e[v * 3 + 1] = my;
          e[v * 3 + 2] = mz;
        }
      }
      d.set(e);
    }
    for (let i = 0; i < p.length; i += 1) p[i] = p[i]! + d[i]!;
  }
  near.update(p);
  const out: Mesh = { ...m, pos: p };
  const f = m.faces;
  const under = (v: number) => inner[v] === 1 && near.gap[v]! < 0.002;
  // a triangle with any inner corner under the skin goes: the lining it belongs to is hidden by the body (or by the piece itself,
  // whose covered skin is hidden), and a kept one would leave that corner inside the body
  const kept = filterFaces(out, (t) => !(under(f[t * 3]!) || under(f[t * 3 + 1]!) || under(f[t * 3 + 2]!)));
  const dropped = (f.length - kept.faces.length) / 3;
  return { mesh: dropped ? kept : out, moved, dropped };
}

/**
 * Cuts the surface exactly along a plane: triangles crossing it are split (new vertices on the plane, shared between neighbours;
 * the corner UVs interpolated), so the cut is a clean line. Vertices within `snap` of the plane move onto it first (no slivers).
 * keep 'below' drops everything on the side the normal points to.
 */
export function clipPlane(m: Mesh, normal: number[], point: number[], keep: 'both' | 'below' = 'below', snap = 0.002, region?: Uint8Array): Mesh {
  const l = Math.hypot(normal[0]!, normal[1]!, normal[2]!);
  const n = [normal[0]! / l, normal[1]! / l, normal[2]! / l];
  const nv = m.pos.length / 3;
  const d = new Float64Array(nv);
  for (let v = 0; v < nv; v += 1) d[v] = (m.pos[v * 3]! - point[0]!) * n[0]! + (m.pos[v * 3 + 1]! - point[1]!) * n[1]! + (m.pos[v * 3 + 2]! - point[2]!) * n[2]!;
  return clipField(m, d, n, keep, snap, region);
}

/**
 * The same cut along any surface given by a signed value per vertex (cut where it is 0; `dir` is the direction a vertex moves in
 * to reach 0 when it is snapped: the value's gradient, roughly).
 */
export function clipField(m: Mesh, dIn: Float64Array, dir: number[], keep: 'both' | 'below' = 'below', snap = 0.002, region?: Uint8Array): Mesh {
  const n = dir;
  const pos = Array.from(m.pos);
  const nv = m.pos.length / 3;
  const d = dIn.slice();
  for (let v = 0; v < nv; v += 1) {
    if (region && !region[v]) continue;
    if (Math.abs(d[v]!) < snap) {
      for (let k = 0; k < 3; k += 1) pos[v * 3 + k] = pos[v * 3 + k]! - d[v]! * n[k]!;
      d[v] = 0;
    }
  }
  const cache = new Map<number, number>();
  const cut = (a: number, b: number) => {
    const key = a < b ? a * nv + b : b * nv + a;
    let i = cache.get(key);
    if (i === undefined) {
      const t = d[a]! / (d[a]! - d[b]!);
      i = pos.length / 3;
      cache.set(key, i);
      pos.push(pos[a * 3]! + (pos[b * 3]! - pos[a * 3]!) * t, pos[a * 3 + 1]! + (pos[b * 3 + 1]! - pos[a * 3 + 1]!) * t, pos[a * 3 + 2]! + (pos[b * 3 + 2]! - pos[a * 3 + 2]!) * t);
    }
    return i;
  };
  const faces: number[] = [];
  const uv: number[] | null = m.uv ? [] : null;
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) {
    const tri = [f[t]!, f[t + 1]!, f[t + 2]!];
    const sg = tri.map((v) => Math.sign(d[v]!));
    const cuv = m.uv ? [0, 1, 2].map((k) => [m.uv![(t + k) * 2]!, m.uv![(t + k) * 2 + 1]!]) : null;
    // outside the region (a local cut) a triangle is never touched
    if (region && !(region[tri[0]!] && region[tri[1]!] && region[tri[2]!])) {
      faces.push(...tri);
      if (uv && cuv) uv.push(...cuv[0]!, ...cuv[1]!, ...cuv[2]!);
      continue;
    }
    if (!(sg.some((s) => s > 0) && sg.some((s) => s < 0))) {
      if (keep === 'both' || !sg.some((s) => s > 0)) {
        faces.push(...tri);
        if (uv && cuv) uv.push(...cuv[0]!, ...cuv[1]!, ...cuv[2]!);
      }
      continue;
    }
    for (const side of keep === 'both' ? [-1, 1] : [-1]) {
      const poly: number[] = [];
      const puv: number[][] = [];
      for (let k = 0; k < 3; k += 1) {
        const a = tri[k]!, b = tri[(k + 1) % 3]!;
        if (Math.sign(d[a]!) !== -side) {
          poly.push(a);
          if (cuv) puv.push(cuv[k]!);
        }
        if (Math.sign(d[a]!) * Math.sign(d[b]!) < 0) {
          poly.push(cut(a, b));
          if (cuv) {
            const s = d[a]! / (d[a]! - d[b]!);
            const ua = cuv[k]!, ub = cuv[(k + 1) % 3]!;
            puv.push([ua[0]! + (ub[0]! - ua[0]!) * s, ua[1]! + (ub[1]! - ua[1]!) * s]);
          }
        }
      }
      for (let k = 1; k < poly.length - 1; k += 1) {
        faces.push(poly[0]!, poly[k]!, poly[k + 1]!);
        if (uv) uv.push(...puv[0]!, ...puv[k]!, ...puv[k + 1]!);
      }
    }
  }
  return compact({ pos: Float64Array.from(pos), faces: Uint32Array.from(faces), uv: uv ? Float32Array.from(uv) : null });
}

interface Cut {
  normal: number[];
  point: number[];
}

/** The rim's vertices in order round it (its longest loop). */
function rimOrder(r: { edges: Array<[number, number]> }): number[] {
  const next = new Map<number, number>();
  for (const [u, v] of r.edges) next.set(u, v);
  const start = r.edges[0]![0];
  const out = [start];
  let v = next.get(start);
  while (v !== undefined && v !== start && out.length <= r.edges.length) {
    out.push(v);
    v = next.get(v);
  }
  return out;
}

/** Vertices within `reach` of the given ones along the surface (edge paths). */
function geodesicBand(m: Mesh, from: number[], reach: number): Uint8Array {
  const adj = adjacency(m);
  const nv = m.pos.length / 3;
  const dist = new Float64Array(nv).fill(Infinity);
  const queue: number[] = [];
  for (const v of from) {
    dist[v] = 0;
    queue.push(v);
  }
  // reach is short (a few centimetres): a plain label-correcting pass is enough
  while (queue.length) {
    const v = queue.shift()!;
    for (let i = adj.start[v]!; i < adj.start[v + 1]!; i += 1) {
      const u = adj.list[i]!;
      const d = dist[v]! + Math.hypot(m.pos[u * 3]! - m.pos[v * 3]!, m.pos[u * 3 + 1]! - m.pos[v * 3 + 1]!, m.pos[u * 3 + 2]! - m.pos[v * 3 + 2]!);
      if (d < dist[u]! && d <= reach) {
        dist[u] = d;
        queue.push(u);
      }
    }
  }
  const band = new Uint8Array(nv);
  for (let v = 0; v < nv; v += 1) band[v] = dist[v]! <= reach ? 1 : 0;
  return band;
}

/** How far under an opening's local middle line the "straight edges" cut may go (m). */
export const CUT_DEPTH = 0.006;

/**
 * The "straight edges" cut line along a rim, from each rim point's offset outwards (`seq`, in order round the rim): just inside the
 * local minimum over a window (about 1/16 of the rim each side), smoothed, but never more than CUT_DEPTH under the rim's local
 * middle (a running median, smoothed). The teeth go; a stitched band next to the edge (a neck rib, a hem's stitch) stays, even
 * where the rim has deep notches.
 */
export function cutLine(seq: number[]): number[] {
  const L = seq.length;
  const k = Math.max(2, Math.round(L / 16));
  const smooth = (x: number[]) => {
    let y = x;
    for (let pass = 0; pass < 3; pass += 1) y = y.map((_, i) => {
      let sum = 0;
      for (let j = -k; j <= k; j += 1) sum += y[(i + j + L) % L]!;
      return sum / (2 * k + 1);
    });
    return y;
  };
  const window = (i: number) => {
    const w: number[] = [];
    for (let j = -k; j <= k; j += 1) w.push(seq[(i + j + L) % L]!);
    return w.sort((x, y) => x - y);
  };
  const low = smooth(seq.map((_, i) => window(i)[0]!));
  const middle = smooth(seq.map((_, i) => {
    const w = window(i);
    return w[w.length >> 1]!;
  }));
  return low.map((x, i) => Math.max(x - 0.003, middle[i]! - CUT_DEPTH));
}

/**
 * The cuts: hem, sleeves, legs at the owner's lengths, and (straightEdges) every ragged opening cut along a smooth line just
 * inside its most inward points, but never more than CUT_DEPTH under its local middle line (so a stitch along the edge stays).
 * The last 3 cm before each cut are smoothed afterwards, across the cloth only, the rim held on its plane.
 */
export function applyCuts(m: Mesh, body: Body, slot: Slot, prm: FitParams, notes: string[]): Mesh {
  const lm = body.lm;
  const cuts: Cut[] = [];
  let out = m;
  const doCut = (c: Cut, region?: Uint8Array) => {
    out = clipPlane(out, c.normal, c.point, 'below', 0.002, region);
    cuts.push(c);
  };
  if (slot === 'top' && prm.hemCut > 0) doCut({ normal: [0, -1, 0], point: [0, prm.hemCut, 0] });
  if (slot === 'top' && prm.sleeveCut > 0) {
    for (const side of [1, -1]) {
      const d = [lm.arm.dir[0] * side, lm.arm.dir[1], lm.arm.dir[2]];
      const o = [lm.arm.origin[0] * side, lm.arm.origin[1], lm.arm.origin[2]];
      doCut({ normal: d, point: [o[0]! + d[0]! * prm.sleeveCut, o[1]! + d[1]! * prm.sleeveCut, o[2]! + d[2]! * prm.sleeveCut] });
    }
  }
  if (slot === 'bottom' && prm.legCut > 0) doCut({ normal: [0, -1, 0], point: [0, prm.legCut, 0] });
  // clean openings: each ragged opening is cut along a smooth line just inside its most inward points (a local cut: only the
  // band next to the opening is touched), so the edge follows the opening's own shape (a curved hem, a saddle-shaped neckline)
  // without its zigzag
  const cleaned: Array<{ n: number[]; centre: number[] }> = [];
  if (prm.straightEdges && (slot === 'top' || slot === 'bottom')) {
    const openings = rims(out).filter((r) => r.perimeter >= 0.12);
    for (const r of openings) {
      const now = rims(out).find((x) => Math.hypot(x.centre[0] - r.centre[0], x.centre[1] - r.centre[1], x.centre[2] - r.centre[2]) < 0.03);
      if (!now || now.verts.length < 8) continue;
      const fit = pca(out.pos, now.verts);
      let n = fit.axes[0]!;
      const rimSet = new Set(now.verts);
      const adjNow = adjacency(out);
      let ix = 0, iy = 0, iz = 0, cnt = 0;
      for (const v of now.verts) for (let i = adjNow.start[v]!; i < adjNow.start[v + 1]!; i += 1) {
        const u = adjNow.list[i]!;
        if (rimSet.has(u)) continue;
        ix += out.pos[u * 3]! - out.pos[v * 3]!;
        iy += out.pos[u * 3 + 1]! - out.pos[v * 3 + 1]!;
        iz += out.pos[u * 3 + 2]! - out.pos[v * 3 + 2]!;
        cnt += 1;
      }
      if (!cnt) continue;
      if (n[0] * ix + n[1] * iy + n[2] * iz > 0) n = [-n[0], -n[1], -n[2]];
      const tOf = (v: number) => (out.pos[v * 3]! - fit.centre[0]) * n[0] + (out.pos[v * 3 + 1]! - fit.centre[1]) * n[1] + (out.pos[v * 3 + 2]! - fit.centre[2]) * n[2];
      const order = rimOrder(now);
      if (order.length < 8) continue;
      const seq = order.map(tOf);
      const L = seq.length;
      const cutLevel = cutLine(seq);
      let depth = 0;
      seq.forEach((t, i) => (depth = Math.max(depth, t - cutLevel[i]!)));
      if (depth < 0.006) continue;
      const band = geodesicBand(out, now.verts, depth + 0.02);
      // the value per vertex: its offset along n minus the cut level at the nearest rim point
      const nv = out.pos.length / 3;
      const field = new Float64Array(nv).fill(-1);
      for (let v = 0; v < nv; v += 1) {
        if (!band[v]) continue;
        let best = 0, bd = Infinity;
        for (let i = 0; i < L; i += 1) {
          const r2 = order[i]!;
          const dd = (out.pos[v * 3]! - out.pos[r2 * 3]!) ** 2 + (out.pos[v * 3 + 1]! - out.pos[r2 * 3 + 1]!) ** 2 + (out.pos[v * 3 + 2]! - out.pos[r2 * 3 + 2]!) ** 2;
          if (dd < bd) {
            bd = dd;
            best = i;
          }
        }
        field[v] = tOf(v) - cutLevel[best]!;
      }
      out = clipField(out, field, n, 'below', 0.0015, band);
      cleaned.push({ n, centre: fit.centre });
      notes.push(`opening at y ${fit.centre[1].toFixed(2)}: ragged edge cut clean (up to ${(depth * 1000).toFixed(0)} mm)`);
    }
  }
  if (!cuts.length && !cleaned.length) return out;
  out = dropSmallParts(out);
  // the cloth next to every cut or cleaned opening: evened out (the rim kept where it is, the cloth above the skin)
  {
    const adj = adjacency(out);
    const rimNb = rimNeighbours(out);
    const p = out.pos;
    const near = new Nearest(body, p.length / 3);
    const band = geodesicBand(out, [...rimNb.keys()], 0.03);
    const zone: number[] = [];
    band.forEach((b, v) => {
      if (b && !rimNb.has(v)) zone.push(v);
    });
    const rimVerts = [...rimNb.keys()];
    // the rim is held above the skin too: a cut across a curved limb (an armhole over the shoulder) puts its new vertices on
    // chords that can dip under the skin, and the smoothing along the edge pulls a rim round a limb inwards
    const held = [...zone, ...rimVerts];
    near.update(p, held);
    const tmp = [0, 0, 0];
    for (let r = 0; r < 10; r += 1) {
      const q = p.slice();
      // across the cloth only: a move along it would slide the picture with the vertex (a straight stitch drawn wavy)
      const vn = vertexNormals(out);
      for (const v of zone) {
        laplace(p, adj, v, tmp);
        const nx = vn[v * 3]!, ny = vn[v * 3 + 1]!, nz = vn[v * 3 + 2]!;
        const d = (tmp[0]! - p[v * 3]!) * nx + (tmp[1]! - p[v * 3 + 1]!) * ny + (tmp[2]! - p[v * 3 + 2]!) * nz;
        q[v * 3] = p[v * 3]! + 0.5 * d * nx;
        q[v * 3 + 1] = p[v * 3 + 1]! + 0.5 * d * ny;
        q[v * 3 + 2] = p[v * 3 + 2]! + 0.5 * d * nz;
      }
      // the rim itself: a light smoothing along the edge
      for (const v of rimVerts) {
        const ns = rimNb.get(v)!;
        if (ns.length !== 2) continue;
        for (let kk = 0; kk < 3; kk += 1) q[v * 3 + kk] = 0.6 * p[v * 3 + kk]! + 0.2 * (p[ns[0]! * 3 + kk]! + p[ns[1]! * 3 + kk]!);
      }
      p.set(q);
      pushOut(p, near, (v) => clearanceAt(slot, body, prm, p[v * 3 + 1]!) * 0.9, 1, held);
    }
  }
  return out;
}

function upperHull(x: number[], y: number[]): number[] {
  const hull: Array<[number, number]> = [];
  for (let i = 0; i < x.length; i += 1) {
    const pt: [number, number] = [x[i]!, y[i]!];
    while (hull.length >= 2) {
      const a = hull[hull.length - 2]!, b = hull[hull.length - 1]!;
      if ((b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]) >= 0) hull.pop();
      else break;
    }
    hull.push(pt);
  }
  return x.map((xx) => {
    for (let i = 1; i < hull.length; i += 1) if (xx <= hull[i]![0]) {
      const a = hull[i - 1]!, b = hull[i]!;
      const f = (xx - a[0]) / (b[0] - a[0] || 1);
      return a[1] + (b[1] - a[1]) * f;
    }
    return hull[hull.length - 1]![1];
  });
}

function interp(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]!) return ys[0]!;
  for (let i = 1; i < xs.length; i += 1) if (x <= xs[i]!) {
    const f = (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]! || 1);
    return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * f;
  }
  return ys[ys.length - 1]!;
}

/**
 * A loose top falls from the chest instead of following the waist in: round the torso's centre line, angle by angle, the cloth's
 * distance from it down the body is replaced by its upper hull (the cloth hangs straight from the chest to the hips over the hollow
 * of the waist and the small of the back). Every vertex moves out by its row's shortfall (never in, at most `cap`).
 */
export function drape(p: Float64Array, body: Body, cap: number): number {
  const lm = body.lm;
  const split = lm.armpitX + 0.06;
  const top = lm.chestY - 0.005;
  const step = 0.02, bins = 36;
  let lowY = Infinity;
  for (let v = 0; v < p.length / 3; v += 1) if (Math.abs(p[v * 3]!) < split) lowY = Math.min(lowY, p[v * 3 + 1]!);
  if (!(lowY < top - 3 * step)) return 0;
  const ys: number[] = [];
  for (let y = top; y > lowY; y -= step) ys.unshift(y);
  const bp = body.pos;
  const zc = ys.map((y) => {
    let s = 0, n = 0;
    for (let v = 0; v < bp.length / 3; v += 1) if (Math.abs(bp[v * 3]!) < 0.2 && Math.abs(bp[v * 3 + 1]! - y) < 0.02) {
      s += bp[v * 3 + 2]!;
      n += 1;
    }
    return n ? s / n : 0;
  });
  const nv = p.length / 3;
  const ang = new Float64Array(nv), rad = new Float64Array(nv), zv = new Float64Array(nv);
  const ai = new Int32Array(nv), yi = new Int32Array(nv);
  const cells = new Map<number, number[]>();
  for (let v = 0; v < nv; v += 1) {
    zv[v] = interp(p[v * 3 + 1]!, ys, zc);
    ang[v] = Math.atan2(p[v * 3 + 2]! - zv[v]!, p[v * 3]!);
    rad[v] = Math.hypot(p[v * 3 + 2]! - zv[v]!, p[v * 3]!);
    ai[v] = ((Math.floor(((ang[v]! + Math.PI) / (2 * Math.PI)) * bins) % bins) + bins) % bins;
    yi[v] = Math.round((p[v * 3 + 1]! - ys[0]!) / step);
    if (Math.abs(p[v * 3]!) < split && yi[v]! >= 0 && yi[v]! < ys.length) {
      const key = yi[v]! * bins + ai[v]!;
      const c = cells.get(key);
      if (c) c.push(rad[v]!);
      else cells.set(key, [rad[v]!]);
    }
  }
  const short: number[][] = ys.map(() => new Array<number>(bins).fill(0));
  for (let j = 0; j < bins; j += 1) {
    const okY: number[] = [], okR: number[] = [];
    ys.forEach((y, i) => {
      const c = cells.get(i * bins + j);
      if (c) {
        okY.push(y);
        okR.push(percentile(c, 0.5));
      }
    });
    if (okY.length < 3) continue;
    const col = ys.map((y) => interp(y, okY, okR));
    const hull = upperHull(ys, col);
    ys.forEach((_, i) => (short[i]![j] = hull[i]! - col[i]!));
  }
  for (let r = 0; r < 3; r += 1) {
    const s2 = short.map((row) => row.map((x, j) => (x * 2 + row[(j + 1) % bins]! + row[(j - 1 + bins) % bins]!) / 4));
    for (let i = 1; i < ys.length - 1; i += 1) for (let j = 0; j < bins; j += 1) short[i]![j] = (s2[i]![j]! * 2 + s2[i - 1]![j]! + s2[i + 1]![j]!) / 4;
    short[0] = s2[0]!;
    short[ys.length - 1] = s2[ys.length - 1]!;
  }
  let maxMove = 0;
  for (let v = 0; v < nv; v += 1) {
    const rows = Math.min(ys.length - 1, Math.max(0, (p[v * 3 + 1]! - ys[0]!) / step));
    const r0 = Math.floor(rows), r1 = Math.min(r0 + 1, ys.length - 1), f = rows - r0;
    const add = Math.min(cap, short[r0]![ai[v]!]!) * (1 - f) + Math.min(cap, short[r1]![ai[v]!]!) * f;
    const w = Math.min(1, Math.max(0, (top - p[v * 3 + 1]!) / 0.06)) * Math.min(1, Math.max(0, (split - Math.abs(p[v * 3]!)) / 0.03));
    if (add * w <= 0) continue;
    const nr = rad[v]! + add * w;
    p[v * 3] = nr * Math.cos(ang[v]!);
    p[v * 3 + 2] = zv[v]! + nr * Math.sin(ang[v]!);
    maxMove = Math.max(maxMove, add * w);
  }
  return maxMove;
}

/** The last folds (e.g. above a cut hem): folded triangles and two rings round them move to their neighbours' mean, kept above the skin. */
export function relaxFolds(m: Mesh, p: Float64Array, body: Body, ease: number, rounds = 40): number {
  const adj = adjacency(m);
  const rim = new Set(boundaryEdges(m).flat());
  const near = new Nearest(body, p.length / 3);
  near.update(p);
  const tmp = [0, 0, 0];
  for (let r = 0; r < rounds; r += 1) {
    const bad = folded(p, m.faces, near);
    let verts = new Set<number>();
    bad.forEach((b, t) => {
      if (b) for (let k = 0; k < 3; k += 1) verts.add(m.faces[t * 3 + k]!);
    });
    if (!verts.size) return 0;
    for (let ring = 0; ring < 2; ring += 1) {
      const w = new Set(verts);
      for (const v of verts) for (let i = adj.start[v]!; i < adj.start[v + 1]!; i += 1) w.add(adj.list[i]!);
      verts = w;
    }
    const q = p.slice();
    for (const v of verts) {
      laplace(p, adj, v, tmp);
      q[v * 3] = tmp[0]!;
      q[v * 3 + 1] = rim.has(v) ? p[v * 3 + 1]! : tmp[1]!;
      q[v * 3 + 2] = tmp[2]!;
    }
    p.set(q);
    near.update(p, verts);
    pushOut(p, near, () => ease, 1, verts);
  }
  return folded(p, m.faces, near).reduce((a, b) => a + b, 0);
}

/** The owner's brush strokes, replayed in order: push (out or in along the body normal) or smooth, with a soft falloff. */
export function applyStrokes(m: Mesh, p: Float64Array, body: Body, strokes: readonly Stroke[], minGap: number): void {
  if (!strokes.length) return;
  const adj = adjacency(m);
  const nv = p.length / 3;
  const near = new Nearest(body, nv);
  near.update(p);
  const tmp = [0, 0, 0];
  for (const s of strokes) {
    const verts: number[] = [];
    const fall: number[] = [];
    for (let v = 0; v < nv; v += 1) {
      const d = Math.hypot(p[v * 3]! - s.x, p[v * 3 + 1]! - s.y, p[v * 3 + 2]! - s.z);
      if (d >= s.radius) continue;
      const f = 1 - (d / s.radius) ** 2;
      verts.push(v);
      fall.push(f * f);
    }
    if (s.mode === 'push') {
      verts.forEach((v, i) => {
        for (let k = 0; k < 3; k += 1) p[v * 3 + k] = p[v * 3 + k]! + near.n[v * 3 + k]! * s.amount * fall[i]!;
      });
    } else {
      for (let r = 0; r < 4; r += 1) {
        const q = p.slice();
        verts.forEach((v, i) => {
          laplace(p, adj, v, tmp);
          for (let k = 0; k < 3; k += 1) q[v * 3 + k] = p[v * 3 + k]! + (tmp[k]! - p[v * 3 + k]!) * 0.6 * fall[i]!;
        });
        p.set(q);
      }
    }
    near.update(p, verts);
    pushOut(p, near, () => minGap, 1, verts);
  }
}

/** Gap statistics in millimetres (from the kept nearest points). */
export function gapStats(p: Float64Array, body: Body): { mean: number; p95: number; inside: number; perVertex: Float64Array } {
  const near = new Nearest(body, p.length / 3);
  near.update(p);
  const g = Array.from(near.gap).filter(Number.isFinite);
  return { mean: (g.reduce((a, b) => a + b, 0) / Math.max(1, g.length)) * 1000, p95: percentile(g, 0.95) * 1000, inside: g.filter((x) => x < 0).length, perVertex: near.gap.slice() };
}
