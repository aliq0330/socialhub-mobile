/**
 * The garment as the engine edits it: welded positions and triangles, with the UVs stored per triangle corner (a seam needs no
 * split vertex, so welding, cutting and hole filling never tear the picture). `toRender` makes the vertex/index arrays a GPU or a
 * GLB wants; `fromRender` goes back.
 */
export interface Mesh {
  /** xyz per vertex */
  pos: Float64Array;
  /** 3 vertex indexes per triangle */
  faces: Uint32Array;
  /** uv per triangle corner (6 numbers per triangle), or null when the garment gets its own UVs later */
  uv: Float32Array | null;
}

export function triCount(m: Mesh): number {
  return m.faces.length / 3;
}
export function vertCount(m: Mesh): number {
  return m.pos.length / 3;
}

/** Drops unused vertices (and degenerate triangles), keeping the order of the rest. */
export function compact(m: Mesh): Mesh {
  const nv = vertCount(m);
  const remap = new Int32Array(nv).fill(-1);
  const keep: number[] = [];
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) {
    if (f[t] === f[t + 1] || f[t + 1] === f[t + 2] || f[t] === f[t + 2]) continue;
    keep.push(t / 3);
  }
  let n = 0;
  const faces = new Uint32Array(keep.length * 3);
  const uv = m.uv ? new Float32Array(keep.length * 6) : null;
  keep.forEach((t, i) => {
    for (let k = 0; k < 3; k += 1) {
      const v = f[t * 3 + k]!;
      if (remap[v] === -1) remap[v] = n++;
      faces[i * 3 + k] = remap[v]!;
    }
    if (uv && m.uv) uv.set(m.uv.subarray(t * 6, t * 6 + 6), i * 6);
  });
  const pos = new Float64Array(n * 3);
  for (let v = 0; v < nv; v += 1) {
    const r = remap[v]!;
    if (r >= 0) {
      pos[r * 3] = m.pos[v * 3]!;
      pos[r * 3 + 1] = m.pos[v * 3 + 1]!;
      pos[r * 3 + 2] = m.pos[v * 3 + 2]!;
    }
  }
  return { pos, faces, uv };
}

/** Joins vertices closer than `tol` (quantised), then compacts. */
export function weld(m: Mesh, tol = 1e-4): Mesh {
  const nv = vertCount(m);
  const map = new Map<string, number>();
  const remap = new Uint32Array(nv);
  for (let v = 0; v < nv; v += 1) {
    const key = `${Math.round(m.pos[v * 3]! / tol)},${Math.round(m.pos[v * 3 + 1]! / tol)},${Math.round(m.pos[v * 3 + 2]! / tol)}`;
    let r = map.get(key);
    if (r === undefined) {
      r = v;
      map.set(key, v);
    }
    remap[v] = r;
  }
  const faces = new Uint32Array(m.faces.length);
  for (let i = 0; i < faces.length; i += 1) faces[i] = remap[m.faces[i]!]!;
  return compact({ pos: m.pos, faces, uv: m.uv });
}

/** Keeps the triangles where `keep(t)` is true. */
export function filterFaces(m: Mesh, keep: (t: number) => boolean): Mesh {
  const nt = triCount(m);
  const idx: number[] = [];
  for (let t = 0; t < nt; t += 1) if (keep(t)) idx.push(t);
  const faces = new Uint32Array(idx.length * 3);
  const uv = m.uv ? new Float32Array(idx.length * 6) : null;
  idx.forEach((t, i) => {
    faces.set(m.faces.subarray(t * 3, t * 3 + 3), i * 3);
    if (uv) uv.set(m.uv!.subarray(t * 6, t * 6 + 6), i * 6);
  });
  return compact({ pos: m.pos, faces, uv });
}

export function cloneMesh(m: Mesh): Mesh {
  return { pos: m.pos.slice(), faces: m.faces.slice(), uv: m.uv ? m.uv.slice() : null };
}

/** Neighbours of every vertex (compressed rows). */
export interface Adjacency {
  start: Uint32Array;
  list: Uint32Array;
}

export function adjacency(m: Mesh): Adjacency {
  const nv = vertCount(m);
  const sets: Array<Set<number>> = Array.from({ length: nv }, () => new Set<number>());
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) {
    const a = f[t]!, b = f[t + 1]!, c = f[t + 2]!;
    sets[a]!.add(b).add(c);
    sets[b]!.add(a).add(c);
    sets[c]!.add(a).add(b);
  }
  const start = new Uint32Array(nv + 1);
  for (let v = 0; v < nv; v += 1) start[v + 1] = start[v]! + sets[v]!.size;
  const list = new Uint32Array(start[nv]!);
  for (let v = 0; v < nv; v += 1) {
    let i = start[v]!;
    for (const u of sets[v]!) list[i++] = u;
  }
  return { start, list };
}

/** Boundary edges (used by one triangle), in triangle order (u -> v). */
export function boundaryEdges(m: Mesh): Array<[number, number]> {
  const cnt = new Map<number, number>();
  const nv = vertCount(m);
  const key = (a: number, b: number) => (a < b ? a * nv + b : b * nv + a);
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      const kk = key(f[t + k]!, f[t + ((k + 1) % 3)]!);
      cnt.set(kk, (cnt.get(kk) ?? 0) + 1);
    }
  }
  const out: Array<[number, number]> = [];
  for (let t = 0; t < f.length; t += 3) {
    for (let k = 0; k < 3; k += 1) {
      const u = f[t + k]!, v = f[t + ((k + 1) % 3)]!;
      if (cnt.get(key(u, v)) === 1) out.push([u, v]);
    }
  }
  return out;
}

export interface Rim {
  edges: Array<[number, number]>;
  verts: number[];
  perimeter: number;
  centre: [number, number, number];
}

class UnionFind {
  parent: Int32Array;
  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i += 1) this.parent[i] = i;
  }
  find(x: number): number {
    const p = this.parent;
    while (p[x] !== x) {
      p[x] = p[p[x]!]!;
      x = p[x]!;
    }
    return x;
  }
  union(a: number, b: number): void {
    this.parent[this.find(a)] = this.find(b);
  }
}

/** Boundary edges grouped into connected rims, longest first. */
export function rims(m: Mesh): Rim[] {
  const edges = boundaryEdges(m);
  const uf = new UnionFind(vertCount(m));
  for (const [u, v] of edges) uf.union(u, v);
  const groups = new Map<number, Array<[number, number]>>();
  for (const e of edges) {
    const r = uf.find(e[0]);
    let g = groups.get(r);
    if (!g) groups.set(r, (g = []));
    g.push(e);
  }
  const p = m.pos;
  const out: Rim[] = [];
  for (const g of groups.values()) {
    const vs = new Set<number>();
    let per = 0;
    for (const [u, v] of g) {
      vs.add(u);
      vs.add(v);
      per += Math.hypot(p[u * 3]! - p[v * 3]!, p[u * 3 + 1]! - p[v * 3 + 1]!, p[u * 3 + 2]! - p[v * 3 + 2]!);
    }
    const verts = [...vs].sort((a, b) => a - b);
    const c: [number, number, number] = [0, 0, 0];
    for (const v of verts) for (let k = 0; k < 3; k += 1) c[k] += p[v * 3 + k]! / verts.length;
    out.push({ edges: g, verts, perimeter: per, centre: c });
  }
  return out.sort((a, b) => b.perimeter - a.perimeter);
}

/** Connected parts of the surface (by shared vertices): a label per triangle and the size of each label. */
export function faceComponents(m: Mesh): { label: Int32Array; sizes: number[] } {
  const uf = new UnionFind(vertCount(m));
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) {
    uf.union(f[t]!, f[t + 1]!);
    uf.union(f[t]!, f[t + 2]!);
  }
  const ids = new Map<number, number>();
  const label = new Int32Array(f.length / 3);
  const sizes: number[] = [];
  for (let t = 0; t < label.length; t += 1) {
    const r = uf.find(f[t * 3]!);
    let id = ids.get(r);
    if (id === undefined) {
      id = sizes.length;
      ids.set(r, id);
      sizes.push(0);
    }
    label[t] = id;
    sizes[id] = sizes[id]! + 1;
  }
  return { label, sizes };
}

export function dropSmallParts(m: Mesh, minTris = 40): Mesh {
  const { label, sizes } = faceComponents(m);
  return filterFaces(m, (t) => sizes[label[t]!]! >= minTris);
}

export function faceNormals(m: Mesh): Float64Array {
  const f = m.faces, p = m.pos;
  const out = new Float64Array(f.length);
  for (let t = 0; t < f.length; t += 3) {
    const a = f[t]! * 3, b = f[t + 1]! * 3, c = f[t + 2]! * 3;
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    out[t] = uy * vz - uz * vy;
    out[t + 1] = uz * vx - ux * vz;
    out[t + 2] = ux * vy - uy * vx;
  }
  return out; // not normalised: the length is twice the area
}

export function vertexNormals(m: Mesh): Float32Array {
  const fn = faceNormals(m);
  const n = new Float64Array(m.pos.length);
  const f = m.faces;
  for (let t = 0; t < f.length; t += 3) for (let k = 0; k < 3; k += 1) {
    const v = f[t + k]! * 3;
    n[v] = n[v]! + fn[t]!;
    n[v + 1] = n[v + 1]! + fn[t + 1]!;
    n[v + 2] = n[v + 2]! + fn[t + 2]!;
  }
  const out = new Float32Array(n.length);
  for (let v = 0; v < n.length; v += 3) {
    const l = Math.hypot(n[v]!, n[v + 1]!, n[v + 2]!) || 1;
    out[v] = n[v]! / l;
    out[v + 1] = n[v + 1]! / l;
    out[v + 2] = n[v + 2]! / l;
  }
  return out;
}

/** Vertex/index arrays: one vertex per (position, uv) pair. `src` is the mesh vertex of each render vertex. */
export interface RenderMesh {
  pos: Float32Array;
  uv: Float32Array | null;
  index: Uint32Array;
  src: Uint32Array;
}

export function toRender(m: Mesh, uvOverride?: Float32Array | null): RenderMesh {
  const uvc = uvOverride !== undefined ? uvOverride : m.uv;
  const f = m.faces;
  if (!uvc) {
    const nv = vertCount(m);
    const src = new Uint32Array(nv);
    for (let i = 0; i < nv; i += 1) src[i] = i;
    return { pos: Float32Array.from(m.pos), uv: null, index: f.slice(), src };
  }
  const map = new Map<string, number>();
  const src: number[] = [];
  const uvs: number[] = [];
  const index = new Uint32Array(f.length);
  for (let c = 0; c < f.length; c += 1) {
    const v = f[c]!;
    const u = uvc[c * 2]!, w = uvc[c * 2 + 1]!;
    const key = `${v}:${Math.round(u * 1e5)}:${Math.round(w * 1e5)}`;
    let r = map.get(key);
    if (r === undefined) {
      r = src.length;
      map.set(key, r);
      src.push(v);
      uvs.push(u, w);
    }
    index[c] = r;
  }
  const pos = new Float32Array(src.length * 3);
  src.forEach((v, i) => {
    pos[i * 3] = m.pos[v * 3]!;
    pos[i * 3 + 1] = m.pos[v * 3 + 1]!;
    pos[i * 3 + 2] = m.pos[v * 3 + 2]!;
  });
  return { pos, uv: Float32Array.from(uvs), index, src: Uint32Array.from(src) };
}

/** Back from vertex/index arrays: positions welded (seams joined), UVs kept per corner. */
export function fromRender(pos: ArrayLike<number>, uv: ArrayLike<number> | null, index: ArrayLike<number>, tol = 1e-5): Mesh {
  const faces = Uint32Array.from(index);
  let cuv: Float32Array | null = null;
  if (uv) {
    cuv = new Float32Array(faces.length * 2);
    for (let c = 0; c < faces.length; c += 1) {
      cuv[c * 2] = uv[faces[c]! * 2]!;
      cuv[c * 2 + 1] = uv[faces[c]! * 2 + 1]!;
    }
  }
  return weld({ pos: Float64Array.from(pos), faces, uv: cuv }, tol);
}

/** Mean of the corner UVs of a vertex over its triangles (for a new vertex placed at a fan centre). */
export function meanCornerUv(m: Mesh, verts: readonly number[]): [number, number] | null {
  if (!m.uv) return null;
  const want = new Set(verts);
  let u = 0, v = 0, n = 0;
  for (let c = 0; c < m.faces.length; c += 1) if (want.has(m.faces[c]!)) {
    u += m.uv[c * 2]!;
    v += m.uv[c * 2 + 1]!;
    n += 1;
  }
  return n ? [u / n, v / n] : null;
}

/** Bounds of a set of positions. */
export function bounds(pos: ArrayLike<number>): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k += 1) {
    const x = pos[i + k]!;
    if (x < min[k]!) min[k] = x;
    if (x > max[k]!) max[k] = x;
  }
  return { min, max };
}

/** A small deterministic random number generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function percentile(values: ArrayLike<number>, q: number): number {
  const a = Array.from(values).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const i = Math.min(a.length - 1, Math.max(0, (a.length - 1) * q));
  const lo = Math.floor(i), hi = Math.ceil(i);
  return a[lo]! + (a[hi]! - a[lo]!) * (i - lo);
}

export function smoothstep(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

/** Eigen decomposition of a symmetric 3x3 matrix (Jacobi): eigenvalues ascending with their unit vectors. */
export function eigenSym3(a: number[]): { values: number[]; vectors: Array<[number, number, number]> } {
  const m = [[a[0]!, a[1]!, a[2]!], [a[3]!, a[4]!, a[5]!], [a[6]!, a[7]!, a[8]!]];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep += 1) {
    let off = 0;
    for (let p = 0; p < 3; p += 1) for (let q = p + 1; q < 3; q += 1) off += m[p]![q]! ** 2;
    if (off < 1e-20) break;
    for (let p = 0; p < 3; p += 1) for (let q = p + 1; q < 3; q += 1) {
      if (Math.abs(m[p]![q]!) < 1e-30) continue;
      const theta = (m[q]![q]! - m[p]![p]!) / (2 * m[p]![q]!);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k += 1) {
        const mkp = m[k]![p]!, mkq = m[k]![q]!;
        m[k]![p] = c * mkp - s * mkq;
        m[k]![q] = s * mkp + c * mkq;
      }
      for (let k = 0; k < 3; k += 1) {
        const mpk = m[p]![k]!, mqk = m[q]![k]!;
        m[p]![k] = c * mpk - s * mqk;
        m[q]![k] = s * mpk + c * mqk;
      }
      for (let k = 0; k < 3; k += 1) {
        const vkp = v[k]![p]!, vkq = v[k]![q]!;
        v[k]![p] = c * vkp - s * vkq;
        v[k]![q] = s * vkp + c * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => m[i]![i]! - m[j]![j]!);
  return {
    values: order.map((i) => m[i]![i]!),
    vectors: order.map((i) => [v[0]![i]!, v[1]![i]!, v[2]![i]!] as [number, number, number]),
  };
}

/** Principal axes of points (centre, axes by spread ascending). */
export function pca(points: ArrayLike<number>, idx?: ArrayLike<number>): { centre: [number, number, number]; axes: Array<[number, number, number]>; spread: number[] } {
  const n = idx ? idx.length : points.length / 3;
  const at = (i: number) => (idx ? idx[i]! : i);
  const c: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i += 1) for (let k = 0; k < 3; k += 1) c[k] += points[at(i) * 3 + k]! / n;
  const cov = new Array<number>(9).fill(0);
  for (let i = 0; i < n; i += 1) {
    const d = [points[at(i) * 3]! - c[0], points[at(i) * 3 + 1]! - c[1], points[at(i) * 3 + 2]! - c[2]];
    for (let r = 0; r < 3; r += 1) for (let s = 0; s < 3; s += 1) cov[r * 3 + s] += (d[r]! * d[s]!) / n;
  }
  const e = eigenSym3(cov);
  return { centre: c, axes: e.vectors, spread: e.values };
}
