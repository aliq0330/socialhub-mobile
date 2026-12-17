/**
 * The file's fine surface detail, written into the normal map ("baking"). A garment file often carries its seams, stitches, ribbing
 * and small folds as real geometry (hundreds of thousands of triangles); the app gets at most 12 000, and the reduction removes
 * exactly those millimetre grooves. Here the file's full surface is compared, texel by texel, with a reduced copy of itself (the
 * same reduction the garment gets), and the difference is stored as a tangent-space normal map: the light then falls on the
 * stitches again although the triangles are gone.
 *
 * Both surfaces are read in the file's own space and matched through the picture's UVs, which the reduction keeps. That makes the
 * map independent of the placement and the fit (the sleeves turned, the cloth pushed out): a tangent-space normal follows the
 * surface as it bends, so the map made once per file and triangle budget fits every slider setting.
 *
 * Convention (the studio viewer and the app both draw garments with three.js, the pictures with `flipY = false` and no tangent
 * attribute, so three.js builds the frame from screen-space derivatives): red tilts the normal along the direction in which u
 * grows, green along the direction in which v grows (v down the picture), blue is the surface normal. A glTF normal map has green
 * the other way round (`flipGreen`).
 *
 * Which side a texel belongs to: one region of the picture can be used by several triangles: a shell with thickness (the inner
 * shell is a copy with the winding turned and the same UVs), mirrored halves (left and right share the picture, UVs mirrored), and
 * parts the fit turned the right way out. The sign of a triangle's area in the picture tells these apart, so the samples are kept
 * per sign and matched to the sign the finished garment uses there (`orient`).
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import { adjacency, vertexNormals, type Mesh } from './mesh.ts';

/** The full surface, sampled into the picture: summed normals per texel, kept apart by the sign of the triangle's UV area. */
export interface DetailSamples {
  size: number;
  /** xyz sums per texel, for triangles with a positive UV area [0] and a negative one [1] */
  sum: [Float32Array, Float32Array];
  count: [Uint16Array, Uint16Array];
  triangles: number;
  ms: number;
}

export interface DetailBake {
  size: number;
  /** RGBA, the normal map at full strength (flat where the garment has no detail) */
  pixels: Uint8ClampedArray;
  /** texels that got a normal from the file's surface */
  texels: number;
  /** of those, the share where the file's surface leans more than 8 degrees off the reduced one */
  detailShare: number;
  meanTiltDeg: number;
  /** texels skipped because several different surfaces of the file share them in the picture */
  conflicts: number;
  /** texels whose detail was turned with the garment's part (the fit turned it the right way out, or an inner shell) */
  turned: number;
  ms: number;
}

const MIN_Z = 0.05;

/**
 * Calls `visit` for every pixel centre (i + 0.5, j + 0.5) inside the triangle (pixel coordinates), with the barycentric weights
 * of corners 1 and 2. Pixels outside the picture are skipped (the garment's pictures are clamped, not tiled).
 */
function raster(W: number, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, visit: (i: number, j: number, w1: number, w2: number) => void): void {
  const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  if (Math.abs(area) < 1e-12) return;
  const i0 = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), i1 = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
  const j0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), j1 = Math.min(W - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
  const inv = 1 / area;
  const eps = -1e-7;
  for (let j = j0; j <= j1; j += 1) {
    const py = j + 0.5;
    for (let i = i0; i <= i1; i += 1) {
      const px = i + 0.5;
      // weight of corner 1: area (0, p, 2); of corner 2: area (0, 1, p)
      const w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * inv;
      const w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * inv;
      if (w1 < eps || w2 < eps || 1 - w1 - w2 < eps) continue;
      visit(i, j, w1, w2);
    }
  }
}

function uvArea(uv: Float32Array, t: number): number {
  const o = t * 6;
  return (uv[o + 2]! - uv[o]!) * (uv[o + 5]! - uv[o + 1]!) - (uv[o + 4]! - uv[o]!) * (uv[o + 3]! - uv[o + 1]!);
}

/** Samples the full surface (the file as read, welded) at `ss` x `ss` points per texel of a `size` picture. */
export function sampleDetail(hi: Mesh, size: number, ss = 2): DetailSamples {
  if (!hi.uv) throw new Error('detail: the file has no UVs');
  const t0 = Date.now();
  const n = vertexNormals(hi);
  const N = size * size;
  const sum: [Float32Array, Float32Array] = [new Float32Array(N * 3), new Float32Array(N * 3)];
  const count: [Uint16Array, Uint16Array] = [new Uint16Array(N), new Uint16Array(N)];
  const W = size * ss;
  const uv = hi.uv;
  const f = hi.faces;
  const nt = f.length / 3;
  for (let t = 0; t < nt; t += 1) {
    const a = uvArea(uv, t);
    if (a === 0) continue;
    const side = a > 0 ? 0 : 1;
    const s = sum[side], c = count[side];
    const A = f[t * 3]! * 3, B = f[t * 3 + 1]! * 3, C = f[t * 3 + 2]! * 3;
    const o = t * 6;
    raster(W, uv[o]! * W, uv[o + 1]! * W, uv[o + 2]! * W, uv[o + 3]! * W, uv[o + 4]! * W, uv[o + 5]! * W, (i, j, w1, w2) => {
      const w0 = 1 - w1 - w2;
      let x = n[A]! * w0 + n[B]! * w1 + n[C]! * w2;
      let y = n[A + 1]! * w0 + n[B + 1]! * w1 + n[C + 1]! * w2;
      let z = n[A + 2]! * w0 + n[B + 2]! * w1 + n[C + 2]! * w2;
      const l = Math.hypot(x, y, z);
      if (!(l > 1e-9)) return;
      x /= l;
      y /= l;
      z /= l;
      const k = ((j / ss) | 0) * size + ((i / ss) | 0);
      if (c[k] === 65535) return;
      s[k * 3] = s[k * 3]! + x;
      s[k * 3 + 1] = s[k * 3 + 1]! + y;
      s[k * 3 + 2] = s[k * 3 + 2]! + z;
      c[k] = c[k]! + 1;
    });
  }
  return { size, sum, count, triangles: nt, ms: Date.now() - t0 };
}

/**
 * The reduced surface's normals, smoothed over their neighbours. The reduction keeps sharp features where it can (a deep groove
 * can survive in part), and the fit smooths the garment again afterwards: against an unsmoothed copy that part of the groove would
 * be missing from the map and from the garment both.
 */
export function smoothNormals(m: Mesh, rounds: number): Float32Array {
  let n = vertexNormals(m);
  if (rounds <= 0) return n;
  const adj = adjacency(m);
  const nv = n.length / 3;
  for (let r = 0; r < rounds; r += 1) {
    const next = new Float32Array(n.length);
    for (let v = 0; v < nv; v += 1) {
      let x = n[v * 3]!, y = n[v * 3 + 1]!, z = n[v * 3 + 2]!;
      for (let e = adj.start[v]!; e < adj.start[v + 1]!; e += 1) {
        const u = adj.list[e]! * 3;
        x += n[u]!;
        y += n[u + 1]!;
        z += n[u + 2]!;
      }
      const l = Math.hypot(x, y, z) || 1;
      next[v * 3] = x / l;
      next[v * 3 + 1] = y / l;
      next[v * 3 + 2] = z / l;
    }
    n = next;
  }
  return n;
}

/** Bit 1: a triangle with a positive UV area covers the texel; bit 2: one with a negative area. */
function signMask(m: Mesh, size: number): Uint8Array {
  const mask = new Uint8Array(size * size);
  const uv = m.uv!;
  const nt = m.faces.length / 3;
  for (let t = 0; t < nt; t += 1) {
    const a = uvArea(uv, t);
    if (a === 0) continue;
    const bit = a > 0 ? 1 : 2;
    const o = t * 6;
    raster(size, uv[o]! * size, uv[o + 1]! * size, uv[o + 2]! * size, uv[o + 3]! * size, uv[o + 4]! * size, uv[o + 5]! * size, (i, j) => {
      mask[j * size + i] |= bit;
    });
  }
  return mask;
}

/** A sign mask grown by `steps` texels into the empty texels around it (the picture's filtering reads past island edges). */
function grow(mask: Uint8Array, S: number, steps: number): Uint8Array {
  let cur = mask;
  for (let s = 0; s < steps; s += 1) {
    const next = cur.slice();
    let grew = 0;
    for (let j = 0; j < S; j += 1) for (let i = 0; i < S; i += 1) {
      const k = j * S + i;
      if (cur[k]) continue;
      const b = (i > 0 ? cur[k - 1]! : 0) | (i < S - 1 ? cur[k + 1]! : 0) | (j > 0 ? cur[k - S]! : 0) | (j < S - 1 ? cur[k + S]! : 0);
      if (b) {
        next[k] = b;
        grew += 1;
      }
    }
    cur = next;
    if (!grew) break;
  }
  return cur;
}

/**
 * The normal map: the sampled full surface against `ref` (the file reduced to the garment's triangle budget, in the file's space).
 * `orient` is the garment as the fit uses it (the same UVs; any space): where it covers a texel only with the other sign than the
 * reduced file, the part was turned (the fit turned it the right way out, or only the inner shell's side is left) and the detail
 * turns with it. `pad` texels are grown past the edges of the picture's islands, so mipmaps do not bleed flat colour into seams.
 */
export function encodeDetail(samples: DetailSamples, ref: Mesh, orient: Mesh | null, pad = Math.max(4, samples.size / 128), smoothRounds = 2): DetailBake {
  if (!ref.uv) throw new Error('detail: the reduced surface has no UVs');
  const t0 = Date.now();
  const S = samples.size;
  const N = S * S;
  const refMask = signMask(ref, S);
  const finalMask = orient?.uv ? grow(signMask(orient, S), S, 2 * pad) : null;
  // per texel: the sign to read (1 positive, 2 negative, 0 none) and whether the detail turns
  const pick = new Uint8Array(N);
  const turn = new Uint8Array(N);
  const loose: number[] = [];
  let decided = 0, decidedTurned = 0;
  for (let k = 0; k < N; k += 1) {
    const r = refMask[k]!;
    if (!r) continue;
    const g = finalMask ? finalMask[k]! : 0;
    const both = r & g;
    if (both) {
      pick[k] = both & 1 ? 1 : 2;
      decided += 1;
    } else if (g) {
      pick[k] = r & 1 ? 1 : 2;
      turn[k] = 1;
      decided += 1;
      decidedTurned += 1;
    } else {
      pick[k] = r & 1 ? 1 : 2;
      loose.push(k);
    }
  }
  // texels the garment does not use (parts the fit left out): as most of the garment, so a turned file stays turned there too
  if (decidedTurned * 2 > decided) for (const k of loose) turn[k] = 1;
  const vn = smoothNormals(ref, smoothRounds);
  const out = new Float32Array(N * 3);
  const valid = new Uint8Array(N);
  let conflicts = 0;
  let turned = 0;
  let tiltSum = 0;
  let tilted = 0;
  let texels = 0;
  const f = ref.faces, p = ref.pos, uv = ref.uv;
  const nt = f.length / 3;
  for (let t = 0; t < nt; t += 1) {
    const a = uvArea(uv, t);
    if (a === 0) continue;
    const bit = a > 0 ? 1 : 2;
    const side = a > 0 ? 0 : 1;
    const A = f[t * 3]! * 3, B = f[t * 3 + 1]! * 3, C = f[t * 3 + 2]! * 3;
    const o = t * 6;
    // gradients of u and v on the triangle (vectors in its plane): g . e1 = du1, g . e2 = du2
    const e1x = p[B]! - p[A]!, e1y = p[B + 1]! - p[A + 1]!, e1z = p[B + 2]! - p[A + 2]!;
    const e2x = p[C]! - p[A]!, e2y = p[C + 1]! - p[A + 1]!, e2z = p[C + 2]! - p[A + 2]!;
    const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z, d22 = e2x * e2x + e2y * e2y + e2z * e2z;
    const det = d11 * d22 - d12 * d12;
    if (!(det > 1e-24)) continue;
    const du1 = uv[o + 2]! - uv[o]!, du2 = uv[o + 4]! - uv[o]!, dv1 = uv[o + 3]! - uv[o + 1]!, dv2 = uv[o + 5]! - uv[o + 1]!;
    const au = (du1 * d22 - du2 * d12) / det, bu = (du2 * d11 - du1 * d12) / det;
    const av = (dv1 * d22 - dv2 * d12) / det, bv = (dv2 * d11 - dv1 * d12) / det;
    const gux = au * e1x + bu * e2x, guy = au * e1y + bu * e2y, guz = au * e1z + bu * e2z;
    const gvx = av * e1x + bv * e2x, gvy = av * e1y + bv * e2y, gvz = av * e1z + bv * e2z;
    const sum = samples.sum[side], count = samples.count[side];
    raster(S, uv[o]! * S, uv[o + 1]! * S, uv[o + 2]! * S, uv[o + 3]! * S, uv[o + 4]! * S, uv[o + 5]! * S, (i, j, w1, w2) => {
      const k = j * S + i;
      if (pick[k] !== bit || valid[k]) return;
      const c = count[k]!;
      if (!c) return;
      let hx = sum[k * 3]!, hy = sum[k * 3 + 1]!, hz = sum[k * 3 + 2]!;
      const hl = Math.hypot(hx, hy, hz);
      // samples that cancel out: different surfaces of the file share this texel (overlapping UVs)
      if (hl < 0.7 * c) {
        conflicts += 1;
        valid[k] = 2;
        return;
      }
      hx /= hl;
      hy /= hl;
      hz /= hl;
      const w0 = 1 - w1 - w2;
      let nx = vn[A]! * w0 + vn[B]! * w1 + vn[C]! * w2;
      let ny = vn[A + 1]! * w0 + vn[B + 1]! * w1 + vn[C + 1]! * w2;
      let nz = vn[A + 2]! * w0 + vn[B + 2]! * w1 + vn[C + 2]! * w2;
      const nl = Math.hypot(nx, ny, nz);
      if (!(nl > 1e-9)) return;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      // the frame three.js builds: the gradients of u and v in the plane square to the normal, scaled by the longer one
      const du = gux * nx + guy * ny + guz * nz, dv = gvx * nx + gvy * ny + gvz * nz;
      const tx = gux - du * nx, ty = guy - du * ny, tz = guz - du * nz;
      const bx = gvx - dv * nx, by = gvy - dv * ny, bz = gvz - dv * nz;
      const tt = tx * tx + ty * ty + tz * tz, bb = bx * bx + by * by + bz * bz, tb = tx * bx + ty * by + tz * bz;
      const g = tt * bb - tb * tb;
      if (!(g > 1e-30)) return;
      const hn = hx * nx + hy * ny + hz * nz;
      const rx = hx - hn * nx, ry = hy - hn * ny, rz = hz - hn * nz;
      const rt = rx * tx + ry * ty + rz * tz, rb = rx * bx + ry * by + rz * bz;
      const sa = (rt * bb - rb * tb) / g, sb = (rb * tt - rt * tb) / g;
      const scale = Math.sqrt(Math.max(tt, bb));
      let x = sa * scale, y = sb * scale;
      let z = Math.max(MIN_Z, hn);
      if (turn[k]) {
        x = -x;
        y = -y;
        turned += 1;
      }
      const l = Math.hypot(x, y, z);
      x /= l;
      y /= l;
      z /= l;
      out[k * 3] = x;
      out[k * 3 + 1] = y;
      out[k * 3 + 2] = z;
      valid[k] = 1;
      texels += 1;
      const tilt = Math.acos(Math.min(1, z));
      tiltSum += tilt;
      if (tilt > (8 * Math.PI) / 180) tilted += 1;
    });
  }
  // grow the islands' edges outwards (conflicted texels stay flat)
  for (let k = 0; k < N; k += 1) if (valid[k] === 2) valid[k] = 0;
  let cur = valid;
  for (let pass = 0; pass < pad; pass += 1) {
    const next = cur.slice();
    let grew = 0;
    for (let j = 0; j < S; j += 1) for (let i = 0; i < S; i += 1) {
      const k = j * S + i;
      if (cur[k]) continue;
      let x = 0, y = 0, z = 0, n = 0;
      for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) {
        const ii = i + di, jj = j + dj;
        if ((di === 0 && dj === 0) || ii < 0 || jj < 0 || ii >= S || jj >= S) continue;
        const q = jj * S + ii;
        if (!cur[q]) continue;
        x += out[q * 3]!;
        y += out[q * 3 + 1]!;
        z += out[q * 3 + 2]!;
        n += 1;
      }
      if (!n) continue;
      const l = Math.hypot(x, y, z) || 1;
      out[k * 3] = x / l;
      out[k * 3 + 1] = y / l;
      out[k * 3 + 2] = z / l;
      next[k] = 1;
      grew += 1;
    }
    cur = next;
    if (!grew) break;
  }
  const pixels = new Uint8ClampedArray(N * 4);
  for (let k = 0; k < N; k += 1) {
    const o = k * 4;
    if (cur[k]) {
      pixels[o] = Math.round((out[k * 3]! * 0.5 + 0.5) * 255);
      pixels[o + 1] = Math.round((out[k * 3 + 1]! * 0.5 + 0.5) * 255);
      pixels[o + 2] = Math.round((out[k * 3 + 2]! * 0.5 + 0.5) * 255);
    } else {
      pixels[o] = 128;
      pixels[o + 1] = 128;
      pixels[o + 2] = 255;
    }
    pixels[o + 3] = 255;
  }
  return {
    size: S,
    pixels,
    texels,
    detailShare: texels ? tilted / texels : 0,
    meanTiltDeg: texels ? (tiltSum / texels) * (180 / Math.PI) : 0,
    conflicts,
    turned,
    ms: Date.now() - t0,
  };
}

function decode(px: Uint8ClampedArray, o: number): [number, number, number] {
  return [(px[o]! / 255) * 2 - 1, (px[o + 1]! / 255) * 2 - 1, (px[o + 2]! / 255) * 2 - 1];
}

function put(px: Uint8ClampedArray, o: number, x: number, y: number, z: number): void {
  const l = Math.hypot(x, y, z) || 1;
  px[o] = Math.round((x / l / 2 + 0.5) * 255);
  px[o + 1] = Math.round((y / l / 2 + 0.5) * 255);
  px[o + 2] = Math.round((z / l / 2 + 0.5) * 255);
  px[o + 3] = 255;
}

/** The detail made stronger or weaker: the tilt is scaled (0 = flat, 1 = as baked). */
export function scaleDetail(px: Uint8ClampedArray, strength: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(px.length);
  for (let o = 0; o < px.length; o += 4) {
    const [x, y, z] = decode(px, o);
    put(out, o, x * strength, y * strength, Math.max(MIN_Z, z));
  }
  return out;
}

/** Two normal maps of the same convention, one on top of the other ("whiteout" blend: the tilts add, flat changes nothing). */
export function blendNormals(a: Uint8ClampedArray, b: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(a.length);
  for (let o = 0; o < a.length; o += 4) {
    const [ax, ay, az] = decode(a, o);
    const [bx, by, bz] = decode(b, o);
    put(out, o, ax + bx, ay + by, Math.max(MIN_Z, az * bz));
  }
  return out;
}

/** A glTF normal map (green: up the picture) in the studio's convention (green: down the picture, the way v grows). In place. */
export function flipGreen(px: Uint8ClampedArray): Uint8ClampedArray {
  for (let o = 1; o < px.length; o += 4) px[o] = 255 - px[o]!;
  return px;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Baking into the garment's own atlas (tops and bottoms)

/** An RGBA picture (the file's colour or normal map), read with repeat like a glTF sampler's default. */
export interface Picture {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface AtlasBake {
  size: number;
  /** RGBA normal map at full strength */
  normal: Uint8ClampedArray;
  /** RGBA colour from the file's picture (null when the file has none) */
  colour: Uint8ClampedArray | null;
  texels: number;
  detailShare: number;
  meanTiltDeg: number;
  /** texels drawn from the file's inner side, where its outer side left the garment's picture empty */
  behind: number;
  /** file triangles (and pieces) cut because they lay across two parts of the garment's picture */
  split: number;
  /** share of the garment's picture area the file's surface reached */
  covered: number;
  /** share of the file's vertices that lie on the garment's outside (the rest: the inside of the cloth, cut parts) */
  used: number;
  ms: number;
}

function sample(pic: Picture, u: number, v: number, out: number[]): void {
  const W = pic.width, H = pic.height, d = pic.data;
  const x = (u - Math.floor(u)) * W - 0.5, y = (v - Math.floor(v)) * H - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const X0 = ((x0 % W) + W) % W, X1 = (X0 + 1) % W, Y0 = ((y0 % H) + H) % H, Y1 = (Y0 + 1) % H;
  for (let c = 0; c < 3; c += 1) {
    const a = d[(Y0 * W + X0) * 4 + c]!, b = d[(Y0 * W + X1) * 4 + c]!, e = d[(Y1 * W + X0) * 4 + c]!, f = d[(Y1 * W + X1) * 4 + c]!;
    out[c] = (a * (1 - fx) + b * fx) * (1 - fy) + (e * (1 - fx) + f * fx) * fy;
  }
}

/** Gradients of u and v on a triangle (vectors in its plane), or null for a degenerate one. */
function uvGradients(p: ArrayLike<number>, A: number, B: number, C: number, uv: ArrayLike<number>, o: number): Float64Array | null {
  const e1x = p[B]! - p[A]!, e1y = p[B + 1]! - p[A + 1]!, e1z = p[B + 2]! - p[A + 2]!;
  const e2x = p[C]! - p[A]!, e2y = p[C + 1]! - p[A + 1]!, e2z = p[C + 2]! - p[A + 2]!;
  const d11 = e1x * e1x + e1y * e1y + e1z * e1z, d12 = e1x * e2x + e1y * e2y + e1z * e2z, d22 = e2x * e2x + e2y * e2y + e2z * e2z;
  const det = d11 * d22 - d12 * d12;
  if (!(det > 1e-30)) return null;
  const du1 = uv[o + 2]! - uv[o]!, du2 = uv[o + 4]! - uv[o]!, dv1 = uv[o + 3]! - uv[o + 1]!, dv2 = uv[o + 5]! - uv[o + 1]!;
  const au = (du1 * d22 - du2 * d12) / det, bu = (du2 * d11 - du1 * d12) / det;
  const av = (dv1 * d22 - dv2 * d12) / det, bv = (dv2 * d11 - dv1 * d12) / det;
  return Float64Array.of(au * e1x + bu * e2x, au * e1y + bu * e2y, au * e1z + bu * e2z, av * e1x + bv * e2x, av * e1y + bv * e2y, av * e1z + bv * e2z);
}

/**
 * A normal `h` in the frame three.js builds from the uv gradients `g` (u then v) and the normal `n`: the coefficients
 * (x, y, z) of normalize(x T + y B + z N), T and B the gradients square to N scaled by the longer one. Null when degenerate.
 */
function toFrame(h: readonly number[], n: readonly number[], g: Float64Array, out: number[]): boolean {
  const du = g[0]! * n[0]! + g[1]! * n[1]! + g[2]! * n[2]!, dv = g[3]! * n[0]! + g[4]! * n[1]! + g[5]! * n[2]!;
  const tx = g[0]! - du * n[0]!, ty = g[1]! - du * n[1]!, tz = g[2]! - du * n[2]!;
  const bx = g[3]! - dv * n[0]!, by = g[4]! - dv * n[1]!, bz = g[5]! - dv * n[2]!;
  const tt = tx * tx + ty * ty + tz * tz, bb = bx * bx + by * by + bz * bz, tb = tx * bx + ty * by + tz * bz;
  const G = tt * bb - tb * tb;
  if (!(G > 1e-30)) return false;
  const hn = h[0]! * n[0]! + h[1]! * n[1]! + h[2]! * n[2]!;
  const rx = h[0]! - hn * n[0]!, ry = h[1]! - hn * n[1]!, rz = h[2]! - hn * n[2]!;
  const rt = rx * tx + ry * ty + rz * tz, rb = rx * bx + ry * by + rz * bz;
  const scale = Math.sqrt(Math.max(tt, bb));
  out[0] = ((rt * bb - rb * tb) / G) * scale;
  out[1] = ((rb * tt - rt * tb) / G) * scale;
  out[2] = hn;
  return true;
}

/** The inverse of `toFrame`: the normal that (x, y, z) stands for in the frame of `g` and `n`. */
function fromFrame(x: number, y: number, z: number, n: readonly number[], g: Float64Array, out: number[]): void {
  const du = g[0]! * n[0]! + g[1]! * n[1]! + g[2]! * n[2]!, dv = g[3]! * n[0]! + g[4]! * n[1]! + g[5]! * n[2]!;
  const tx = g[0]! - du * n[0]!, ty = g[1]! - du * n[1]!, tz = g[2]! - du * n[2]!;
  const bx = g[3]! - dv * n[0]!, by = g[4]! - dv * n[1]!, bz = g[5]! - dv * n[2]!;
  const s = 1 / (Math.sqrt(Math.max(tx * tx + ty * ty + tz * tz, bx * bx + by * by + bz * bz)) || 1);
  const ox = (x * tx + y * bx) * s + z * n[0]!, oy = (x * ty + y * by) * s + z * n[1]!, oz = (x * tz + y * bz) * s + z * n[2]!;
  const l = Math.hypot(ox, oy, oz) || 1;
  out[0] = ox / l;
  out[1] = oy / l;
  out[2] = oz / l;
}

/**
 * The file's surface onto the garment's atlas: each vertex of the file (its own space) is put on the nearest point of the garment
 * as it lies in the file's space (`rest`), facing the same way (the inside of the cloth and far parts are left out), and the file's
 * triangles are drawn into the atlas there: their normals (with the file's own normal map, if any) in the garment's frame, and the
 * colour of the file's picture at their UVs. `reach` is in the garment's units (metres): how far a vertex may lie off the garment.
 */
export function bakeAtlas(o: {
  hi: Mesh;
  low: Mesh;
  rest: Float64Array;
  chart: Int32Array;
  size: number;
  picture: Picture | null;
  normalPicture: Picture | null;
  /** per garment triangle: 1 on a part the fit turned the right way out (the file's side seen from outside is its back) */
  turned?: Uint8Array;
  reach?: number;
  ss?: number;
}): AtlasBake {
  const t0 = Date.now();
  const S = o.size, N = S * S, ss = o.ss ?? 2, W = S * ss;
  const low = o.low, rest = o.rest, hi = o.hi;
  if (!low.uv) throw new Error('bake: the garment has no atlas');
  const lowRest: Mesh = { pos: rest, faces: low.faces, uv: low.uv };
  const ln = smoothNormals(lowRest, 0);
  const nl = low.faces.length / 3;
  // the garment's scale in the file's space
  let placedLen = 0, restLen = 0;
  for (let t = 0; t < nl; t += 1) {
    const a = low.faces[t * 3]! * 3, b = low.faces[t * 3 + 1]! * 3;
    placedLen += Math.hypot(low.pos[a]! - low.pos[b]!, low.pos[a + 1]! - low.pos[b + 1]!, low.pos[a + 2]! - low.pos[b + 2]!);
    restLen += Math.hypot(rest[a]! - rest[b]!, rest[a + 1]! - rest[b + 1]!, rest[a + 2]! - rest[b + 2]!);
  }
  const reach = ((o.reach ?? 0.02) * restLen) / (placedLen || 1);
  // the length one drawn sample covers on the garment (rest space): a piece of a file triangle smaller than that is not cut further
  let area3 = 0, areaUv = 0;
  for (let t = 0; t < nl; t += 1) {
    const A = low.faces[t * 3]! * 3, B = low.faces[t * 3 + 1]! * 3, C = low.faces[t * 3 + 2]! * 3;
    const e1x = rest[B]! - rest[A]!, e1y = rest[B + 1]! - rest[A + 1]!, e1z = rest[B + 2]! - rest[A + 2]!;
    const e2x = rest[C]! - rest[A]!, e2y = rest[C + 1]! - rest[A + 1]!, e2z = rest[C + 2]! - rest[A + 2]!;
    area3 += Math.hypot(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x) / 2;
    const u = t * 6;
    areaUv += Math.abs((low.uv[u + 2]! - low.uv[u]!) * (low.uv[u + 5]! - low.uv[u + 1]!) - (low.uv[u + 4]! - low.uv[u]!) * (low.uv[u + 3]! - low.uv[u + 1]!)) / 2;
  }
  const sampleLen = Math.sqrt(area3 / (areaUv || 1)) / W;
  const grads: Array<Float64Array | null> = [];
  for (let t = 0; t < nl; t += 1) grads.push(uvGradients(rest, low.faces[t * 3]! * 3, low.faces[t * 3 + 1]! * 3, low.faces[t * 3 + 2]! * 3, low.uv, t * 6));
  // a triangle the file's space turns over or twists (a fold of the rest shape: the vertices the fit filled in, a sleeve's armpit)
  // lays its picture mirrored: nothing is drawn on it, its neighbours' detail grows over it
  {
    const hand = new Int8Array(nl);
    let plus = 0, minus = 0;
    for (let t = 0; t < nl; t += 1) {
      const g = grads[t];
      if (!g) continue;
      const A = low.faces[t * 3]! * 3, B = low.faces[t * 3 + 1]! * 3, C = low.faces[t * 3 + 2]! * 3;
      const e1x = rest[B]! - rest[A]!, e1y = rest[B + 1]! - rest[A + 1]!, e1z = rest[B + 2]! - rest[A + 2]!;
      const e2x = rest[C]! - rest[A]!, e2y = rest[C + 1]! - rest[A + 1]!, e2z = rest[C + 2]! - rest[A + 2]!;
      let fx = e1y * e2z - e1z * e2y, fy = e1z * e2x - e1x * e2z, fz = e1x * e2y - e1y * e2x;
      const fl = Math.hypot(fx, fy, fz) || 1;
      fx /= fl;
      fy /= fl;
      fz /= fl;
      const sx = ln[A]! + ln[B]! + ln[C]!, sy = ln[A + 1]! + ln[B + 1]! + ln[C + 1]!, sz = ln[A + 2]! + ln[B + 2]! + ln[C + 2]!;
      const sl = Math.hypot(sx, sy, sz) || 1;
      if ((fx * sx + fy * sy + fz * sz) / sl < 0.5) {
        grads[t] = null;
        continue;
      }
      const cx = g[1]! * g[5]! - g[2]! * g[4]!, cy = g[2]! * g[3]! - g[0]! * g[5]!, cz = g[0]! * g[4]! - g[1]! * g[3]!;
      hand[t] = cx * fx + cy * fy + cz * fz > 0 ? 1 : -1;
      if (hand[t]! > 0) plus += 1;
      else minus += 1;
    }
    const major = plus >= minus ? 1 : -1;
    for (let t = 0; t < nl; t += 1) if (hand[t] !== major) grads[t] = null;
  }
  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(Float32Array.from(rest), 3));
  geom.setIndex(new BufferAttribute(Uint32Array.from(low.faces), 1));
  const bvh = new MeshBVH(geom, { indirect: true });
  // a point of the file put on the garment: its triangle, its place in the atlas, the garment's normal there and which side of
  // the cloth it is (1: the outside; 2: the inside or the far side of a sleeve, facing the other way)
  interface OnGarment {
    face: number;
    u: number;
    v: number;
    nx: number;
    ny: number;
    nz: number;
    side: number;
  }
  const q = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const project = (x: number, y: number, z: number, hx: number, hy: number, hz: number, out: OnGarment): boolean => {
    q.set(x, y, z);
    const r = bvh.closestPointToPoint(q, hit, 0, reach);
    if (!r) return false;
    const t = r.faceIndex;
    if (!grads[t]) return false;
    const A = low.faces[t * 3]! * 3, B = low.faces[t * 3 + 1]! * 3, C = low.faces[t * 3 + 2]! * 3;
    const ax = rest[A]!, ay = rest[A + 1]!, az = rest[A + 2]!;
    const v0x = rest[B]! - ax, v0y = rest[B + 1]! - ay, v0z = rest[B + 2]! - az;
    const v1x = rest[C]! - ax, v1y = rest[C + 1]! - ay, v1z = rest[C + 2]! - az;
    const v2x = r.point.x - ax, v2y = r.point.y - ay, v2z = r.point.z - az;
    const d00 = v0x * v0x + v0y * v0y + v0z * v0z, d01 = v0x * v1x + v0y * v1y + v0z * v1z, d11 = v1x * v1x + v1y * v1y + v1z * v1z;
    const d20 = v2x * v0x + v2y * v0y + v2z * v0z, d21 = v2x * v1x + v2y * v1y + v2z * v1z;
    const den = d00 * d11 - d01 * d01;
    if (!(den > 0)) return false;
    const b1 = (d11 * d20 - d01 * d21) / den, b2 = (d00 * d21 - d01 * d20) / den, b0 = 1 - b1 - b2;
    let nx = ln[A]! * b0 + ln[B]! * b1 + ln[C]! * b2, ny = ln[A + 1]! * b0 + ln[B + 1]! * b1 + ln[C + 1]! * b2, nz = ln[A + 2]! * b0 + ln[B + 2]! * b1 + ln[C + 2]! * b2;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    // the inside of the cloth (and the far side of a sleeve) faces the other way: kept apart, used only where the outside left
    // the garment's picture empty
    const sg = turned && turned[t] ? -1 : 1;
    const facing = (hx * nx + hy * ny + hz * nz) * sg;
    if (facing >= 0.2) out.side = 1;
    else if (facing <= -0.2) out.side = 2;
    else return false;
    out.face = t;
    const uo = t * 6;
    out.u = low.uv![uo]! * b0 + low.uv![uo + 2]! * b1 + low.uv![uo + 4]! * b2;
    out.v = low.uv![uo + 1]! * b0 + low.uv![uo + 3]! * b1 + low.uv![uo + 5]! * b2;
    out.nx = nx;
    out.ny = ny;
    out.nz = nz;
    return true;
  };
  // every vertex of the file onto the garment
  const hn = vertexNormals(hi);
  const nh = hi.pos.length / 3;
  const turned = o.turned;
  const onG: Array<OnGarment | null> = new Array(nh).fill(null);
  let used = 0;
  for (let v = 0; v < nh; v += 1) {
    const g: OnGarment = { face: -1, u: 0, v: 0, nx: 0, ny: 0, nz: 0, side: 0 };
    if (!project(hi.pos[v * 3]!, hi.pos[v * 3 + 1]!, hi.pos[v * 3 + 2]!, hn[v * 3]!, hn[v * 3 + 1]!, hn[v * 3 + 2]!, g)) continue;
    onG[v] = g;
    if (g.side === 1) used += 1;
  }
  // the file's triangles drawn into the atlas
  const sum = new Float32Array(N * 3);
  const col = o.picture && hi.uv ? new Float32Array(N * 3) : null;
  const count = new Uint16Array(N);
  const huv = hi.uv;
  const hf = hi.faces;
  const nt = hf.length / 3;
  const h: number[] = [0, 0, 0], n: number[] = [0, 0, 0], e: number[] = [0, 0, 0], c: number[] = [0, 0, 0], m: number[] = [0, 0, 0];
  // a corner of a (piece of a) file triangle: where it lies on the garment and the file's normal and UV there
  interface Corner {
    g: OnGarment;
    x: number;
    y: number;
    z: number;
    hx: number;
    hy: number;
    hz: number;
    u: number;
    v: number;
  }
  let front: Uint8Array | null = null;
  let behind = 0, split = 0;
  const tgOf = (f: number) => (turned && turned[f] ? -1 : 1);
  const draw = (A: Corner, B: Corner, C: Corner, hg: Float64Array | null, pass: number) => {
    const tg = tgOf(A.g.face);
    const sg = pass === 2 ? -tg : tg;
    raster(W, A.g.u * W, A.g.v * W, B.g.u * W, B.g.v * W, C.g.u * W, C.g.v * W, (i, j, w1, w2) => {
      const w0 = 1 - w1 - w2;
      h[0] = A.hx * w0 + B.hx * w1 + C.hx * w2;
      h[1] = A.hy * w0 + B.hy * w1 + C.hy * w2;
      h[2] = A.hz * w0 + B.hz * w1 + C.hz * w2;
      let l = Math.hypot(h[0]!, h[1]!, h[2]!);
      if (!(l > 1e-9)) return;
      h[0] /= l;
      h[1] /= l;
      h[2] /= l;
      const u = A.u * w0 + B.u * w1 + C.u * w2;
      const v = A.v * w0 + B.v * w1 + C.v * w2;
      if (hg && o.normalPicture) {
        // the file's own normal map (glTF: green up the picture) in the file triangle's frame
        sample(o.normalPicture, u, v, m);
        fromFrame((m[0]! / 255) * 2 - 1, -((m[1]! / 255) * 2 - 1), Math.max(MIN_Z, (m[2]! / 255) * 2 - 1), h, hg, h);
      }
      if (sg < 0) {
        h[0] = -h[0]!;
        h[1] = -h[1]!;
        h[2] = -h[2]!;
      }
      n[0] = A.g.nx * w0 + B.g.nx * w1 + C.g.nx * w2;
      n[1] = A.g.ny * w0 + B.g.ny * w1 + C.g.ny * w2;
      n[2] = A.g.nz * w0 + B.g.nz * w1 + C.g.nz * w2;
      l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
      n[0] /= l;
      n[1] /= l;
      n[2] /= l;
      const lf = w0 >= w1 && w0 >= w2 ? A.g.face : w1 >= w2 ? B.g.face : C.g.face;
      const g = grads[lf];
      if (!g || !toFrame(h, n, g, e)) return;
      const k = ((j / ss) | 0) * S + ((i / ss) | 0);
      if (count[k] === 65535 || (front && front[k])) return;
      if (front && !count[k]) behind += 1;
      e[2] = Math.max(MIN_Z, e[2]!);
      l = Math.hypot(e[0]!, e[1]!, e[2]!);
      sum[k * 3] = sum[k * 3]! + e[0]! / l;
      sum[k * 3 + 1] = sum[k * 3 + 1]! + e[1]! / l;
      sum[k * 3 + 2] = sum[k * 3 + 2]! + e[2]! / l;
      if (col && o.picture) {
        sample(o.picture, u, v, c);
        col[k * 3] = col[k * 3]! + c[0]!;
        col[k * 3 + 1] = col[k * 3 + 1]! + c[1]!;
        col[k * 3 + 2] = col[k * 3 + 2]! + c[2]!;
      }
      count[k] = count[k]! + 1;
    });
  };
  const oneChart = (A: Corner, B: Corner, C: Corner) => {
    const ch = o.chart[A.g.face]!;
    return ch >= 0 && o.chart[B.g.face] === ch && o.chart[C.g.face] === ch && tgOf(B.g.face) === tgOf(A.g.face) && tgOf(C.g.face) === tgOf(A.g.face);
  };
  const mid = (A: Corner, B: Corner, pass: number): Corner | null => {
    const x = (A.x + B.x) / 2, y = (A.y + B.y) / 2, z = (A.z + B.z) / 2;
    let hx = A.hx + B.hx, hy = A.hy + B.hy, hz = A.hz + B.hz;
    const l = Math.hypot(hx, hy, hz) || 1;
    hx /= l;
    hy /= l;
    hz /= l;
    const g: OnGarment = { face: -1, u: 0, v: 0, nx: 0, ny: 0, nz: 0, side: 0 };
    if (!project(x, y, z, hx, hy, hz, g) || g.side !== pass) return null;
    return { g, x, y, z, hx, hy, hz, u: (A.u + B.u) / 2, v: (A.v + B.v) / 2 };
  };
  // a file triangle across two charts (a large flat one at a chart's edge) is cut in four until each piece lies in one chart:
  // dropping it left a band without the file's picture along the edge
  const drawSplit = (A: Corner, B: Corner, C: Corner, hg: Float64Array | null, pass: number, depth: number) => {
    if (oneChart(A, B, C)) {
      draw(A, B, C, hg, pass);
      return;
    }
    if (depth >= 6) return;
    const longest = Math.max(Math.hypot(A.x - B.x, A.y - B.y, A.z - B.z), Math.hypot(B.x - C.x, B.y - C.y, B.z - C.z), Math.hypot(C.x - A.x, C.y - A.y, C.z - A.z));
    if (longest < sampleLen * 1.5) return;
    split += 1;
    const ab = mid(A, B, pass), bc = mid(B, C, pass), ca = mid(C, A, pass);
    if (ab && ca) drawSplit(A, ab, ca, hg, pass, depth + 1);
    if (ab && bc) drawSplit(ab, B, bc, hg, pass, depth + 1);
    if (bc && ca) drawSplit(ca, bc, C, hg, pass, depth + 1);
    if (ab && bc && ca) drawSplit(ab, bc, ca, hg, pass, depth + 1);
  };
  const corner = (vi: number, t: number, k: number): Corner => ({
    g: onG[vi]!,
    x: hi.pos[vi * 3]!,
    y: hi.pos[vi * 3 + 1]!,
    z: hi.pos[vi * 3 + 2]!,
    hx: hn[vi * 3]!,
    hy: hn[vi * 3 + 1]!,
    hz: hn[vi * 3 + 2]!,
    u: huv ? huv[t * 6 + k * 2]! : 0,
    v: huv ? huv[t * 6 + k * 2 + 1]! : 0,
  });
  // first the outside; then the inside, only into the texels the outside left empty (its normal turned to face out)
  for (const pass of [1, 2]) {
    if (pass === 2) {
      front = new Uint8Array(N);
      for (let k = 0; k < N; k += 1) if (count[k]) front[k] = 1;
    }
    for (let t = 0; t < nt; t += 1) {
      const a = hf[t * 3]!, b = hf[t * 3 + 1]!, d = hf[t * 3 + 2]!;
      const ga = onG[a], gb = onG[b], gd = onG[d];
      if (!ga || !gb || !gd || ga.side !== pass || gb.side !== pass || gd.side !== pass) continue;
      const hg = o.normalPicture && huv ? uvGradients(hi.pos, a * 3, b * 3, d * 3, huv, t * 6) : null;
      drawSplit(corner(a, t, 0), corner(b, t, 1), corner(d, t, 2), hg, pass, 0);
    }
  }
  // the garment's own picture area (to know which empty texels lie inside it)
  const inside = new Uint8Array(N);
  for (let t = 0; t < nl; t += 1) {
    const u = low.uv;
    raster(S, u[t * 6]! * S, u[t * 6 + 1]! * S, u[t * 6 + 2]! * S, u[t * 6 + 3]! * S, u[t * 6 + 4]! * S, u[t * 6 + 5]! * S, (i, j) => {
      inside[j * S + i] = 1;
    });
  }
  const out = new Float32Array(N * 3);
  const cout = col ? new Float32Array(N * 3) : null;
  let valid = new Uint8Array(N);
  let texels = 0, tilted = 0, tiltSum = 0, insideN = 0, insideHit = 0;
  const mean = [0, 0, 0];
  for (let k = 0; k < N; k += 1) {
    if (inside[k]) insideN += 1;
    const cnt = count[k]!;
    if (!cnt) continue;
    const x = sum[k * 3]!, y = sum[k * 3 + 1]!, z = sum[k * 3 + 2]!;
    const l = Math.hypot(x, y, z) || 1;
    out[k * 3] = x / l;
    out[k * 3 + 1] = y / l;
    out[k * 3 + 2] = z / l;
    if (cout && col) for (let ch = 0; ch < 3; ch += 1) {
      cout[k * 3 + ch] = col[k * 3 + ch]! / cnt;
      mean[ch] += cout[k * 3 + ch]!;
    }
    valid[k] = 1;
    texels += 1;
    if (inside[k]) insideHit += 1;
    const tilt = Math.acos(Math.min(1, z / l));
    tiltSum += tilt;
    if (tilt > (8 * Math.PI) / 180) tilted += 1;
  }
  if (texels) for (let ch = 0; ch < 3; ch += 1) mean[ch] /= texels;
  // grow into the gaps inside the garment's area and a margin past every chart's edge, nowhere else
  const pad = Math.max(4, S / 128);
  const zone = inside.slice();
  for (let pass = 0; pass < pad; pass += 1) {
    const z = zone.slice();
    for (let j = 0; j < S; j += 1) for (let i = 0; i < S; i += 1) {
      const k = j * S + i;
      if (zone[k]) continue;
      if ((i > 0 && zone[k - 1]) || (i < S - 1 && zone[k + 1]) || (j > 0 && zone[k - S]) || (j < S - 1 && zone[k + S])) z[k] = 1;
    }
    zone.set(z);
  }
  for (let pass = 0; pass < 96; pass += 1) {
    const next = valid.slice();
    let grew = 0;
    for (let j = 0; j < S; j += 1) for (let i = 0; i < S; i += 1) {
      const k = j * S + i;
      if (valid[k] || !zone[k]) continue;
      let x = 0, y = 0, z = 0, r = 0, g = 0, b = 0, cnt = 0;
      for (let dj = -1; dj <= 1; dj += 1) for (let di = -1; di <= 1; di += 1) {
        const ii = i + di, jj = j + dj;
        if ((di === 0 && dj === 0) || ii < 0 || jj < 0 || ii >= S || jj >= S) continue;
        const q2 = jj * S + ii;
        if (!valid[q2]) continue;
        x += out[q2 * 3]!;
        y += out[q2 * 3 + 1]!;
        z += out[q2 * 3 + 2]!;
        if (cout) {
          r += cout[q2 * 3]!;
          g += cout[q2 * 3 + 1]!;
          b += cout[q2 * 3 + 2]!;
        }
        cnt += 1;
      }
      if (!cnt) continue;
      const l = Math.hypot(x, y, z) || 1;
      out[k * 3] = x / l;
      out[k * 3 + 1] = y / l;
      out[k * 3 + 2] = z / l;
      if (cout) {
        cout[k * 3] = r / cnt;
        cout[k * 3 + 1] = g / cnt;
        cout[k * 3 + 2] = b / cnt;
      }
      next[k] = 1;
      grew += 1;
    }
    valid = next;
    if (!grew) break;
  }
  const normal = new Uint8ClampedArray(N * 4);
  const colour = cout ? new Uint8ClampedArray(N * 4) : null;
  for (let k = 0; k < N; k += 1) {
    const q4 = k * 4;
    if (valid[k]) {
      normal[q4] = Math.round((out[k * 3]! * 0.5 + 0.5) * 255);
      normal[q4 + 1] = Math.round((out[k * 3 + 1]! * 0.5 + 0.5) * 255);
      normal[q4 + 2] = Math.round((out[k * 3 + 2]! * 0.5 + 0.5) * 255);
    } else {
      normal[q4] = 128;
      normal[q4 + 1] = 128;
      normal[q4 + 2] = 255;
    }
    normal[q4 + 3] = 255;
    if (colour && cout) {
      const src = valid[k] ? cout : null;
      colour[q4] = Math.round(src ? src[k * 3]! : mean[0]!);
      colour[q4 + 1] = Math.round(src ? src[k * 3 + 1]! : mean[1]!);
      colour[q4 + 2] = Math.round(src ? src[k * 3 + 2]! : mean[2]!);
      colour[q4 + 3] = 255;
    }
  }
  geom.dispose();
  return {
    size: S,
    normal,
    colour,
    texels,
    detailShare: texels ? tilted / texels : 0,
    meanTiltDeg: texels ? (tiltSum / texels) * (180 / Math.PI) : 0,
    behind,
    split,
    covered: insideN ? insideHit / insideN : 0,
    used: nh ? used / nh : 0,
    ms: Date.now() - t0,
  };
}
