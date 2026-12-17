/**
 * Knit UVs for a top, in picture tiles (ported from `fit_garment.py` garment_uvs). Three pieces, as a real top is sewn: the body (a
 * tube with a seam on top of each shoulder) and the two sleeves (tubes, seam under the arm). In each piece the stitch rows follow a
 * direction field (body: down the front and back, over the shoulder towards the front or the back; sleeves: along the arm to the
 * cuff) and the columns run across it; the UVs are the least-squares fit to that field (conjugate gradients), so the stitches keep
 * their size and stay straight where the field allows and any stretch is spread out evenly.
 */
import type { Body } from './body.ts';
import { KNIT_TILE_M } from './knit.ts';
import { percentile, type Mesh } from './mesh.ts';

function interp(x: number, xs: number[], ys: number[]): number {
  if (x <= xs[0]!) return ys[0]!;
  for (let i = 1; i < xs.length; i += 1) if (x <= xs[i]!) {
    const f = (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]! || 1);
    return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * f;
  }
  return ys[ys.length - 1]!;
}

function fillNaN(xs: number[], ys: number[]): number[] {
  const okX: number[] = [], okY: number[] = [];
  ys.forEach((y, i) => {
    if (Number.isFinite(y)) {
      okX.push(xs[i]!);
      okY.push(y);
    }
  });
  return okX.length ? xs.map((x) => interp(x, okX, okY)) : ys.map(() => 0);
}

function movingAverage(v: number[], k: number): number[] {
  return v.map((_, i) => {
    const s = v.slice(Math.max(0, i - k), i + k + 1);
    return s.reduce((a, b) => a + b, 0) / s.length;
  });
}

function gradient(y: number[], x: number[]): number[] {
  return y.map((_, i) => {
    if (y.length < 2) return 0;
    if (i === 0) return (y[1]! - y[0]!) / (x[1]! - x[0]!);
    if (i === y.length - 1) return (y[i]! - y[i - 1]!) / (x[i]! - x[i - 1]!);
    return (y[i + 1]! - y[i - 1]!) / (x[i + 1]! - x[i - 1]!);
  });
}

/** Symmetric sparse matrix, assembled by rows. */
class Sparse {
  rows: Array<Map<number, number>>;
  constructor(n: number) {
    this.rows = Array.from({ length: n }, () => new Map());
  }
  add(i: number, j: number, v: number): void {
    const r = this.rows[i]!;
    r.set(j, (r.get(j) ?? 0) + v);
  }
  csr(): { start: Uint32Array; col: Uint32Array; val: Float64Array; diag: Float64Array } {
    const n = this.rows.length;
    const start = new Uint32Array(n + 1);
    this.rows.forEach((r, i) => (start[i + 1] = start[i]! + r.size));
    const col = new Uint32Array(start[n]!);
    const val = new Float64Array(start[n]!);
    const diag = new Float64Array(n);
    this.rows.forEach((r, i) => {
      let k = start[i]!;
      for (const [j, v] of r) {
        col[k] = j;
        val[k] = v;
        if (j === i) diag[i] = v;
        k += 1;
      }
    });
    return { start, col, val, diag };
  }
}

/** Jacobi-preconditioned conjugate gradients from the guess x. */
function solve(a: ReturnType<Sparse['csr']>, b: Float64Array, x: Float64Array, iters = 3000, tol = 1e-9): Float64Array {
  const n = b.length;
  const mul = (v: Float64Array, out: Float64Array) => {
    for (let i = 0; i < n; i += 1) {
      let s = 0;
      for (let k = a.start[i]!; k < a.start[i + 1]!; k += 1) s += a.val[k]! * v[a.col[k]!]!;
      out[i] = s;
    }
  };
  const r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), ap = new Float64Array(n);
  mul(x, ap);
  let bn = 0;
  for (let i = 0; i < n; i += 1) {
    r[i] = b[i]! - ap[i]!;
    bn += b[i]! * b[i]!;
  }
  bn = Math.sqrt(bn) || 1;
  for (let i = 0; i < n; i += 1) z[i] = r[i]! / (a.diag[i]! || 1);
  p.set(z);
  let rz = 0;
  for (let i = 0; i < n; i += 1) rz += r[i]! * z[i]!;
  for (let it = 0; it < iters; it += 1) {
    mul(p, ap);
    let pap = 0;
    for (let i = 0; i < n; i += 1) pap += p[i]! * ap[i]!;
    if (!pap) break;
    const alpha = rz / pap;
    let rn = 0;
    for (let i = 0; i < n; i += 1) {
      x[i] = x[i]! + alpha * p[i]!;
      r[i] = r[i]! - alpha * ap[i]!;
      rn += r[i]! * r[i]!;
    }
    if (Math.sqrt(rn) / bn < tol) break;
    let rz2 = 0;
    for (let i = 0; i < n; i += 1) {
      z[i] = r[i]! / (a.diag[i]! || 1);
      rz2 += r[i]! * z[i]!;
    }
    const beta = rz2 / rz;
    rz = rz2;
    for (let i = 0; i < n; i += 1) p[i] = z[i]! + beta * p[i]!;
  }
  return x;
}

/** Returns corner UVs (6 per triangle) in picture tiles, with the column counts used. */
export function knitUvs(m: Mesh, body: Body): { uv: Float32Array; columns: number; armColumns: number } {
  const lm = body.lm;
  const pos = m.pos, faces = m.faces;
  const nv = pos.length / 3, nt = faces.length / 3;
  const split = lm.armpitX + 0.06;
  const wristX = lm.arm.origin[0] + lm.arm.dir[0] * lm.arm.length;
  let gyMin = Infinity, gyMax = -Infinity;
  for (let v = 0; v < nv; v += 1) {
    gyMin = Math.min(gyMin, pos[v * 3 + 1]!);
    gyMax = Math.max(gyMax, pos[v * 3 + 1]!);
  }
  // torso axis depth per height, from the garment itself
  const ys: number[] = [];
  for (let y = gyMin; y <= gyMax + 1e-9; y += 0.02) ys.push(y);
  const zc = fillNaN(ys, ys.map((y) => {
    let lo = Infinity, hi = -Infinity, n = 0;
    for (let v = 0; v < nv; v += 1) if (Math.abs(pos[v * 3 + 1]! - y) < 0.012 && Math.abs(pos[v * 3]!) < 0.12) {
      lo = Math.min(lo, pos[v * 3 + 2]!);
      hi = Math.max(hi, pos[v * 3 + 2]!);
      n += 1;
    }
    return n > 5 ? (lo + hi) / 2 : NaN;
  }));
  // arm axis per |x|, from the body
  const xs: number[] = [];
  for (let x = lm.armpitX; x < wristX; x += 0.02) xs.push(x);
  const bp = body.pos;
  const ayRaw: number[] = [], azRaw: number[] = [];
  for (const x of xs) {
    let ylo = Infinity, yhi = -Infinity, zlo = Infinity, zhi = -Infinity;
    for (let v = 0; v < bp.length / 3; v += 1) {
      if (Math.abs(Math.abs(bp[v * 3]!) - x) >= 0.012) continue;
      const y = bp[v * 3 + 1]!;
      if (y < lm.armpitY - 0.1 || y > lm.shoulderTopY + 0.1) continue;
      ylo = Math.min(ylo, y);
      yhi = Math.max(yhi, y);
      zlo = Math.min(zlo, bp[v * 3 + 2]!);
      zhi = Math.max(zhi, bp[v * 3 + 2]!);
    }
    ayRaw.push(Number.isFinite(ylo) ? (ylo + yhi) / 2 : NaN);
    azRaw.push(Number.isFinite(zlo) ? (zlo + zhi) / 2 : NaN);
  }
  const ay = movingAverage(fillNaN(xs, ayRaw), 2), az = movingAverage(fillNaN(xs, azRaw), 2);
  const armpitY = lm.armpitY;
  // a whole number of stitch columns round the body, from the median perimeter under the arms
  const perims: number[] = [];
  for (let y = gyMin + 0.04; y < armpitY - 0.04; y += 0.02) {
    const sl: Array<[number, number, number]> = [];
    const zy = interp(y, ys, zc);
    for (let v = 0; v < nv; v += 1) if (Math.abs(pos[v * 3 + 1]! - y) < 0.006 && Math.abs(pos[v * 3]!) < split) sl.push([pos[v * 3]!, pos[v * 3 + 2]!, Math.atan2(pos[v * 3]!, pos[v * 3 + 2]! - zy)]);
    if (sl.length <= 20) continue;
    sl.sort((a, b) => a[2] - b[2]);
    let per = 0;
    for (let i = 0; i < sl.length; i += 1) {
      const a = sl[i]!, b = sl[(i + 1) % sl.length]!;
      per += Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
    perims.push(per);
  }
  const columns = Math.max(4, Math.round((perims.length ? percentile(perims, 0.5) : 0.9) / KNIT_TILE_M));
  const armColumns = Math.max(3, Math.round((2 * Math.PI * (lm.armRadius + 0.012)) / KNIT_TILE_M));

  // per triangle: normal, area, gradients of the corner hat functions
  const nrm = new Float64Array(nt * 3), area = new Float64Array(nt), grads = new Float64Array(nt * 9), cent = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t += 1) {
    const i0 = faces[t * 3]! * 3, i1 = faces[t * 3 + 1]! * 3, i2 = faces[t * 3 + 2]! * 3;
    const P = [0, 1, 2].map((k) => [pos[[i0, i1, i2][k]!]!, pos[[i0, i1, i2][k]! + 1]!, pos[[i0, i1, i2][k]! + 2]!]);
    const e1 = [P[1]![0]! - P[0]![0]!, P[1]![1]! - P[0]![1]!, P[1]![2]! - P[0]![2]!];
    const e2 = [P[2]![0]! - P[0]![0]!, P[2]![1]! - P[0]![1]!, P[2]![2]! - P[0]![2]!];
    const cr = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    const a2 = Math.max(Math.hypot(cr[0]!, cr[1]!, cr[2]!), 1e-12);
    const n = cr.map((c) => c / a2);
    nrm.set(n, t * 3);
    area[t] = a2 / 2;
    for (let k = 0; k < 3; k += 1) {
      const A = P[(k + 1) % 3]!, B = P[(k + 2) % 3]!;
      const e = [B[0]! - A[0]!, B[1]! - A[1]!, B[2]! - A[2]!];
      // n x (opposite edge) / (2 area)
      grads[t * 9 + k * 3] = (n[1]! * e[2]! - n[2]! * e[1]!) / a2;
      grads[t * 9 + k * 3 + 1] = (n[2]! * e[0]! - n[0]! * e[2]!) / a2;
      grads[t * 9 + k * 3 + 2] = (n[0]! * e[1]! - n[1]! * e[0]!) / a2;
    }
    for (let k = 0; k < 3; k += 1) cent[t * 3 + k] = (P[0]![k]! + P[1]![k]! + P[2]![k]!) / 3;
  }
  const piece = new Uint8Array(nt), front = new Uint8Array(nt);
  const side = new Float64Array(nt);
  const dirs = new Float64Array(nt * 3), across = new Float64Array(nt * 3);
  const dyArm = gradient(ay, xs), dzArm = gradient(az, xs);
  for (let t = 0; t < nt; t += 1) {
    const cx = cent[t * 3]!, cy = cent[t * 3 + 1]!, cz = cent[t * 3 + 2]!;
    const sleeve = Math.abs(cx) > split;
    side[t] = Math.sign(cx) || 1;
    piece[t] = sleeve ? (cx > 0 ? 1 : 2) : 0;
    front[t] = cz > interp(cy, ys, zc) ? 1 : 0;
    let d: number[];
    if (sleeve) {
      const ax = Math.abs(cx);
      d = [side[t]!, interp(ax, xs, dyArm), interp(ax, xs, dzArm)];
    } else d = [0, -1, front[t] ? 0.35 : -0.35];
    const n = [nrm[t * 3]!, nrm[t * 3 + 1]!, nrm[t * 3 + 2]!];
    const dn = d[0]! * n[0]! + d[1]! * n[1]! + d[2]! * n[2]!;
    d = d.map((x, k) => x - n[k]! * dn);
    const l = Math.max(Math.hypot(d[0]!, d[1]!, d[2]!), 1e-9);
    d = d.map((x) => x / l);
    dirs.set(d, t * 3);
    across.set([n[1]! * d[2]! - n[2]! * d[1]!, n[2]! * d[0]! - n[0]! * d[2]!, n[0]! * d[1]! - n[1]! * d[0]!], t * 3);
  }
  // vertex copies per piece; on top of the shoulders the front and back panels are separate
  const vertPieces = new Map<number, Set<string>>();
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) {
    const v = faces[t * 3 + k]!;
    let s = vertPieces.get(v);
    if (!s) vertPieces.set(v, (s = new Set()));
    s.add(`${piece[t]}:${front[t]}`);
  }
  const seam = new Set<number>();
  for (const [v, s] of vertPieces) if (s.has('0:1') && s.has('0:0') && pos[v * 3 + 1]! > armpitY + 0.03) seam.add(v);
  const keys = new Map<string, number>();
  const src: number[] = [];
  const lf = new Uint32Array(nt * 3);
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) {
    const v = faces[t * 3 + k]!;
    const key = `${v}:${piece[t]}:${piece[t] === 0 && seam.has(v) ? front[t] : '-'}`;
    let i = keys.get(key);
    if (i === undefined) {
      i = src.length;
      keys.set(key, i);
      src.push(v);
    }
    lf[t * 3 + k] = i;
  }
  const nl = src.length;
  const lpiece = new Uint8Array(nl);
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) lpiece[lf[t * 3 + k]!] = piece[t]!;
  const rawAngle = (i: number) => {
    const v = src[i]!;
    const x = pos[v * 3]!, y = pos[v * 3 + 1]!, z = pos[v * 3 + 2]!;
    if (lpiece[i]! > 0) {
      const a = Math.abs(x);
      return Math.atan2(z - interp(a, xs, az), y - interp(a, xs, ay));
    }
    return Math.atan2(x, z - interp(y, ys, zc));
  };
  const ang = new Float64Array(nl);
  for (let i = 0; i < nl; i += 1) ang[i] = rawAngle(i);
  const shift = new Float64Array(nt * 3);
  const period = new Float64Array(nt);
  const turn = new Float64Array(nt);
  for (let t = 0; t < nt; t += 1) {
    const a0 = ang[lf[t * 3]!]!;
    for (let k = 0; k < 3; k += 1) {
      const da = ang[lf[t * 3 + k]!]! - a0;
      shift[t * 3 + k] = da > Math.PI ? -1 : da < -Math.PI ? 1 : 0;
    }
    period[t] = piece[t]! > 0 ? armColumns : columns;
    turn[t] = piece[t]! > 0 ? -side[t]! : 1;
  }
  const anchorU = new Float64Array(nl), anchorV = new Float64Array(nl);
  for (let i = 0; i < nl; i += 1) {
    const v = src[i]!;
    const vturn = lpiece[i]! > 0 ? (pos[v * 3]! > 0 ? -1 : 1) : 1;
    anchorU[i] = ((ang[i]! * (lpiece[i]! > 0 ? armColumns : columns)) / (2 * Math.PI)) * vturn;
    anchorV[i] = -pos[v * 3 + 1]! / KNIT_TILE_M;
  }
  const fitField = (target: Float64Array, shiftS: Float64Array, per: Float64Array, anchor: Float64Array) => {
    const keep = 1e-4;
    const A = new Sparse(nl);
    const b = new Float64Array(nl);
    for (let t = 0; t < nt; t += 1) {
      const w = area[t]!;
      // constant part of each triangle's gradient from the wrap-around shift
      const sh = [0, 0, 0];
      for (let k = 0; k < 3; k += 1) for (let ax = 0; ax < 3; ax += 1) sh[ax] += grads[t * 9 + k * 3 + ax]! * shiftS[t * 3 + k]! * per[t]!;
      const r = [target[t * 3]! / KNIT_TILE_M - sh[0]!, target[t * 3 + 1]! / KNIT_TILE_M - sh[1]!, target[t * 3 + 2]! / KNIT_TILE_M - sh[2]!];
      for (let k = 0; k < 3; k += 1) {
        const ck = lf[t * 3 + k]!;
        const gk = [grads[t * 9 + k * 3]!, grads[t * 9 + k * 3 + 1]!, grads[t * 9 + k * 3 + 2]!];
        b[ck] = b[ck]! + w * (gk[0]! * r[0]! + gk[1]! * r[1]! + gk[2]! * r[2]!);
        for (let l = 0; l < 3; l += 1) {
          const cl = lf[t * 3 + l]!;
          A.add(ck, cl, w * (gk[0]! * grads[t * 9 + l * 3]! + gk[1]! * grads[t * 9 + l * 3 + 1]! + gk[2]! * grads[t * 9 + l * 3 + 2]!));
        }
      }
    }
    for (let i = 0; i < nl; i += 1) {
      A.add(i, i, keep * keep);
      b[i] = b[i]! + keep * keep * anchor[i]!;
    }
    return solve(A.csr(), b, anchor.slice());
  };
  const shiftU = new Float64Array(nt * 3);
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) shiftU[t * 3 + k] = shift[t * 3 + k]! * turn[t]!;
  const u = fitField(across, shiftU, period, anchorU);
  const v = fitField(dirs, new Float64Array(nt * 3), new Float64Array(nt), anchorV);
  const uv = new Float32Array(nt * 6);
  for (let t = 0; t < nt; t += 1) for (let k = 0; k < 3; k += 1) {
    uv[t * 6 + k * 2] = u[lf[t * 3 + k]!]! + shiftU[t * 3 + k]! * period[t]!;
    uv[t * 6 + k * 2 + 1] = v[lf[t * 3 + k]!]!;
  }
  return { uv, columns, armColumns };
}
