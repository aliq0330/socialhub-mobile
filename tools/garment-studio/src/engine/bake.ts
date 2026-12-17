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
