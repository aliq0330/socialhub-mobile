/**
 * "Bedenden üret": a garment made from the body itself instead of a foreign file forced onto it. Its shape is the body's own surface
 * (so nothing is warped: no balloon hips, no wavy zipper, no turned sleeves), cut straight at the neck, the sleeves and the hem,
 * laid off the skin by the ease, smoothed over the body's small hollows, and, for a top that reaches below the crotch, continued as
 * one skirt round both legs (never two leg tubes). Its weights are the body's own (copied from the skin point each vertex came from;
 * the skirt rule of `skin.ts` below the crotch), its hidden body triangles are the region it covers, its pictures are made here:
 * one colour and, for a puffer, quilted channels as a height field written into the normal map (and lightly into the geometry), so
 * they are straight and even by construction.
 *
 *   top:    neck (`upperEdge`) to the hem (`hemCut`), the arms to `sleeveCut` from the shoulder joint; below the crotch a skirt
 *           (`flare`: metres of widening per metre down, an A-line);
 *   bottom: waist (`upperEdge`) to the leg ends (`legCut`).
 */
import { makeAtlas } from './atlas.ts';
import type { Body } from './body.ts';
import { EDGE_ROWS, thickenEdges, THICKNESS } from './edges.ts';
import { applyStrokes, clearanceAt, clipPlane, conform, drape, gapStats, relaxFolds } from './fit.ts';
import { hiddenBodyTriangles, toBase64, type HiddenTriangles } from './hide.ts';
import { boundaryEdges, dropSmallParts, faceComponents, faceNormals, filterFaces, fromRender, rims, toRender, triCount, vertexNormals, type Mesh } from './mesh.ts';
import { FitError, LIMITS, type FitParams, type Slot } from './params.ts';
import type { FitResult, Progress } from './pipeline.ts';
import { simplifyMesh, subdivide } from './simplify.ts';
import { skinWeights, skirtWeights, type Skin } from './skin.ts';
import { armAlong, bodySurface, onArm, skirtJoinHeight } from './legs.ts';

export { armAlong, onArm, skirtJoinHeight };

type V3 = [number, number, number];

/** The default cut heights of a garment made from the body (m; the studio's sliders start here). */
export function bodyDefaults(body: Body, slot: 'top' | 'bottom'): { upperEdge: number; sleeveCut: number; hemCut: number; legCut: number } {
  const lm = body.lm;
  return {
    upperEdge: slot === 'top' ? lm.neckY + 0.05 : lm.hipsY + 0.07,
    sleeveCut: lm.arm.length - 0.03,
    hemCut: lm.crotchY + 0.1,
    legCut: lm.ankleY + 0.06,
  };
}

/** Where a top is cut when its settings leave a cut off (0): the defaults. */
function cuts(body: Body, slot: 'top' | 'bottom', prm: FitParams) {
  const d = bodyDefaults(body, slot);
  const lm = body.lm;
  return {
    upper: prm.upperEdge > 0 ? prm.upperEdge : d.upperEdge,
    sleeve: Math.min(lm.arm.length - 0.02, prm.sleeveCut > 0 ? prm.sleeveCut : d.sleeveCut),
    hem: prm.hemCut > 0 ? prm.hemCut : d.hemCut,
    leg: prm.legCut > 0 ? prm.legCut : d.legCut,
  };
}

/** Height of the body's convex outline round `c` in direction `u` (xz) at height y: how far out the skin reaches (body samples). */
function outlineReach(body: Body, y: number, c: [number, number], dirs: Array<[number, number]>): Float64Array {
  const s = body.samples;
  const out = new Float64Array(dirs.length).fill(0);
  for (let i = 0; i < s.length; i += 3) {
    if (Math.abs(s[i + 1]! - y) > 0.008) continue;
    const dx = s[i]! - c[0], dz = s[i + 2]! - c[1];
    for (let k = 0; k < dirs.length; k += 1) {
      const d = dx * dirs[k]![0] + dz * dirs[k]![1];
      if (d > out[k]!) out[k] = d;
    }
  }
  return out;
}

/** The bottom opening of the cut torso as one ordered loop (the boundary's own direction), or null. */
function bottomLoop(m: Mesh, nearY: number): number[] | null {
  const rs = rims(m).filter((r) => r.perimeter > 0.3);
  if (!rs.length) return null;
  const r = rs.reduce((a, b) => (Math.abs(b.centre[1] - nearY) < Math.abs(a.centre[1] - nearY) ? b : a));
  const next = new Map<number, number>();
  for (const [u, v] of r.edges) next.set(u, v);
  const start = r.edges[0]![0];
  const loop = [start];
  for (let v = next.get(start); v !== undefined && v !== start; v = next.get(v)) {
    loop.push(v);
    if (loop.length > r.edges.length + 1) return null;
  }
  return loop.length === r.edges.length ? loop : null;
}

/**
 * A skirt round both legs, hung from the torso's bottom loop: rings down to the hem, each vertex straight below its loop vertex,
 * pushed out to at least the legs' outline (+ clearance) and widened by `flare`. Faces continue the torso's orientation.
 */
function addSkirt(m: Mesh, loop: number[], body: Body, prm: FitParams, hem: number, rows: number): { mesh: Mesh; added: number } {
  const n = loop.length;
  const P = m.pos;
  let cx = 0, cz = 0, ly = 0;
  for (const v of loop) {
    cx += P[v * 3]! / n;
    cz += P[v * 3 + 2]! / n;
    ly += P[v * 3 + 1]! / n;
  }
  const dirs: Array<[number, number]> = loop.map((v) => {
    const dx = P[v * 3]! - cx, dz = P[v * 3 + 2]! - cz;
    const l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  });
  const r0 = loop.map((v) => Math.hypot(P[v * 3]! - cx, P[v * 3 + 2]! - cz));
  const nv0 = P.length / 3;
  const pos = new Float64Array(P.length + n * rows * 3);
  pos.set(P);
  for (let j = 1; j <= rows; j += 1) {
    const f = j / rows;
    const y = ly + (hem - ly) * f;
    const reach = outlineReach(body, y, [cx, cz], dirs);
    const clear = clearanceAt('top', body, prm, y);
    let rad = loop.map((_, i) => Math.max(r0[i]! + prm.flare * (ly - y), reach[i]! + clear + 0.004));
    // a smooth ring (the legs' outline has corners between the thighs)
    for (let s = 0; s < 4; s += 1) rad = rad.map((r, i) => Math.max(r, (r * 2 + rad[(i + 1) % n]! + rad[(i + n - 1) % n]!) / 4));
    loop.forEach((v, i) => {
      // the ring keeps the loop's height pattern for the first rows and is flat (y = the row's height) at the hem
      const yv = P[v * 3 + 1]! + (hem - P[v * 3 + 1]!) * f;
      const o = (nv0 + (j - 1) * n + i) * 3;
      pos[o] = cx + dirs[i]![0] * rad[i]!;
      pos[o + 1] = yv;
      pos[o + 2] = cz + dirs[i]![1] * rad[i]!;
    });
  }
  const at = (j: number, i: number) => (j === 0 ? loop[i % n]! : nv0 + (j - 1) * n + (i % n));
  const faces = new Uint32Array(m.faces.length + rows * n * 6);
  faces.set(m.faces);
  let o = m.faces.length;
  for (let j = 1; j <= rows; j += 1) for (let i = 0; i < n; i += 1) {
    // the loop runs along the torso's boundary edges (a -> b); the new triangles walk that edge the other way
    const a = at(j - 1, i), b = at(j - 1, i + 1), c = at(j, i), d = at(j, i + 1);
    faces.set([b, a, c, b, c, d], o);
    o += 6;
  }
  const mesh: Mesh = { pos, faces, uv: null };
  // check the skirt faces outwards (away from the legs' centre); turn it if not
  const fn = faceNormals(mesh);
  let dot = 0;
  for (let t = m.faces.length / 3; t < faces.length / 3; t += 1) {
    const v = faces[t * 3]!;
    dot += fn[t * 3]! * (pos[v * 3]! - cx) + fn[t * 3 + 2]! * (pos[v * 3 + 2]! - cz);
  }
  if (dot < 0) for (let t = m.faces.length / 3; t < faces.length / 3; t += 1) {
    const b = faces[t * 3 + 1]!;
    faces[t * 3 + 1] = faces[t * 3 + 2]!;
    faces[t * 3 + 2] = b;
  }
  return { mesh, added: rows * n * 2 };
}

// ---------------------------------------------------------------------------------------------------------------- quilting

/**
 * The quilted channels as a height field over the garment: horizontal channels on the body and the skirt (counted up from the hem),
 * rings round each sleeve (counted from the cuff), a seam at the armhole and a zipper down the front of a top. `height` is in metres
 * (0 in a seam, `relief` on a channel's crown). Used for the geometry (`quiltDepth`) and the normal map (`detail` x relief).
 */
export interface QuiltShape {
  slot: 'top' | 'bottom';
  spacing: number;
  hem: number;
  sleeveEnd: number;
  /** half width of the zipper's band (0: none) */
  zipper: number;
  frontZ: number;
}

export function quiltShape(body: Body, slot: 'top' | 'bottom', prm: FitParams): QuiltShape {
  const c = cuts(body, slot, prm);
  return { slot, spacing: prm.quiltSpacing, hem: slot === 'top' ? c.hem : c.leg, sleeveEnd: c.sleeve, zipper: slot === 'top' && prm.quiltSpacing > 0 ? 0.009 : 0, frontZ: body.lm.chestZ };
}

/** A channel's profile over one period (phase 0..1, 0 and 1 the seams): 0 in the seam, 1 on the crown, flat-topped. */
export function channel(phase: number): number {
  const f = phase - Math.floor(phase);
  const k = Math.abs(2 * f - 1);
  return 1 - k * k * k * k;
}

/** 0..1: how much of a quilt seam's stitch line there is at this phase (a narrow groove). */
function stitch(phase: number, spacing: number): number {
  const f = phase - Math.floor(phase);
  const d = Math.min(f, 1 - f) * spacing;
  return Math.exp(-((d / 0.0018) ** 2));
}

export interface QuiltSample {
  /** 0..1 profile (0 in a seam) */
  puff: number;
  /** 0..1 stitch groove */
  seam: number;
  /** 0: cloth; 1: the zipper's teeth; 2: its tape */
  zip: 0 | 1 | 2;
}

export function quiltAt(body: Body, q: QuiltShape, x: number, y: number, z: number): QuiltSample {
  if (q.spacing <= 0) return { puff: 1, seam: 0, zip: 0 };
  if (q.zipper > 0 && Math.abs(x) < q.zipper && z > q.frontZ && !onArm(body, x, y, z, 0.02)) return { puff: 1, seam: 0, zip: Math.abs(x) < 0.0035 ? 1 : 2 };
  if (q.slot === 'top' && onArm(body, x, y, z, 0.02)) {
    const t = armAlong(body, x, y, z);
    const phase = (q.sleeveEnd - t) / q.spacing;
    // the armhole seam: the sleeve's last channel ends there
    const toSeam = (t - 0.02) / q.spacing;
    const puff = Math.min(channel(phase), channel(Math.max(0, Math.min(0.5, toSeam))));
    return { puff, seam: Math.max(stitch(phase, q.spacing), stitch(toSeam, q.spacing)), zip: 0 };
  }
  const phase = (y - q.hem) / q.spacing;
  let puff = channel(phase), seam = stitch(phase, q.spacing);
  if (q.slot === 'top') {
    // the body's side of the armhole seam
    const t = armAlong(body, x, y, z);
    if (y > body.lm.armpitY - 0.03 && t > -0.06) {
      const toSeam = (0.02 - t) / q.spacing;
      puff = Math.min(puff, channel(Math.max(0, Math.min(0.5, toSeam))));
      seam = Math.max(seam, stitch(toSeam, q.spacing));
    }
  }
  if (q.zipper > 0 && z > q.frontZ && Math.abs(x) < q.zipper + 0.03) {
    // the channels end at the zipper's tape
    const toZip = (Math.abs(x) - q.zipper) / q.spacing;
    puff = Math.min(puff, channel(Math.max(0, Math.min(0.5, toZip))));
    seam = Math.max(seam, stitch(toZip, q.spacing));
  }
  return { puff, seam, zip: 0 };
}

/** Height of the quilted surface (m) for the normal map: the channel's crown, minus the stitch groove; the zipper's teeth ridged. */
function quiltHeight(body: Body, q: QuiltShape, relief: number, x: number, y: number, z: number): number {
  const s = quiltAt(body, q, x, y, z);
  if (s.zip === 1) return relief * 0.35 + 0.0006 * Math.cos((y / 0.003) * Math.PI * 2);
  if (s.zip === 2) return relief * 0.15;
  return relief * Math.sqrt(s.puff) - 0.0012 * s.seam;
}

/**
 * The pictures of a garment made from the body, in its atlas: one colour (darker in the seams, a zipper down a top's front) and
 * the quilting's normal map (red along u, green along v: the studio's convention, `docs/GARMENT-STUDIO.md`). Pixels are RGBA,
 * `size` square; triangles are drawn with a margin of `pad` pixels so the charts' edges do not bleed.
 */
export function quiltPictures(m: Mesh, body: Body, q: QuiltShape, colour: readonly number[], relief: number, size: number, pad = 3): { base: Uint8ClampedArray; normal: Uint8ClampedArray; covered: number } {
  const S = size;
  const base = new Uint8ClampedArray(S * S * 4);
  const normal = new Uint8ClampedArray(S * S * 4);
  const best = new Float32Array(S * S).fill(Infinity);
  for (let i = 0; i < S * S; i += 1) {
    base.set([colour[0]!, colour[1]!, colour[2]!, 255], i * 4);
    normal.set([128, 128, 255, 255], i * 4);
  }
  const uv = m.uv!;
  const P = m.pos;
  const fn = faceNormals(m);
  const eps = 0.0015;
  let covered = 0;
  for (let t = 0; t < m.faces.length / 3; t += 1) {
    const ia = m.faces[t * 3]!, ib = m.faces[t * 3 + 1]!, ic = m.faces[t * 3 + 2]!;
    const A = [uv[t * 6]! * S, uv[t * 6 + 1]! * S], B = [uv[t * 6 + 2]! * S, uv[t * 6 + 3]! * S], C = [uv[t * 6 + 4]! * S, uv[t * 6 + 5]! * S];
    const den = (B[1]! - C[1]!) * (A[0]! - C[0]!) + (C[0]! - B[0]!) * (A[1]! - C[1]!);
    if (Math.abs(den) < 1e-9) continue;
    // tangent frame: the directions in which u and v grow on the surface
    const e1 = [P[ib * 3]! - P[ia * 3]!, P[ib * 3 + 1]! - P[ia * 3 + 1]!, P[ib * 3 + 2]! - P[ia * 3 + 2]!];
    const e2 = [P[ic * 3]! - P[ia * 3]!, P[ic * 3 + 1]! - P[ia * 3 + 1]!, P[ic * 3 + 2]! - P[ia * 3 + 2]!];
    const du1 = (B[0]! - A[0]!) / S, dv1 = (B[1]! - A[1]!) / S, du2 = (C[0]! - A[0]!) / S, dv2 = (C[1]! - A[1]!) / S;
    const r = 1 / (du1 * dv2 - du2 * dv1 || 1e-12);
    const T: V3 = [(e1[0]! * dv2 - e2[0]! * dv1) * r, (e1[1]! * dv2 - e2[1]! * dv1) * r, (e1[2]! * dv2 - e2[2]! * dv1) * r];
    const Bt: V3 = [(e2[0]! * du1 - e1[0]! * du2) * r, (e2[1]! * du1 - e1[1]! * du2) * r, (e2[2]! * du1 - e1[2]! * du2) * r];
    const N: V3 = [fn[t * 3]!, fn[t * 3 + 1]!, fn[t * 3 + 2]!];
    // T and B into the surface's plane, unit length
    for (const v of [T, Bt]) {
      const d = v[0] * N[0] + v[1] * N[1] + v[2] * N[2];
      v[0] -= d * N[0];
      v[1] -= d * N[1];
      v[2] -= d * N[2];
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      v[0] /= l;
      v[1] /= l;
      v[2] /= l;
    }
    const x0 = Math.max(0, Math.floor(Math.min(A[0]!, B[0]!, C[0]!) - pad)), x1 = Math.min(S - 1, Math.ceil(Math.max(A[0]!, B[0]!, C[0]!) + pad));
    const y0 = Math.max(0, Math.floor(Math.min(A[1]!, B[1]!, C[1]!) - pad)), y1 = Math.min(S - 1, Math.ceil(Math.max(A[1]!, B[1]!, C[1]!) + pad));
    for (let py = y0; py <= y1; py += 1) for (let px = x0; px <= x1; px += 1) {
      const sx = px + 0.5, sy = py + 0.5;
      let l0 = ((B[1]! - C[1]!) * (sx - C[0]!) + (C[0]! - B[0]!) * (sy - C[1]!)) / den;
      let l1 = ((C[1]! - A[1]!) * (sx - C[0]!) + (A[0]! - C[0]!) * (sy - C[1]!)) / den;
      let l2 = 1 - l0 - l1;
      let out = 0;
      if (l0 < 0 || l1 < 0 || l2 < 0) {
        // outside: the distance to the triangle (pixels, roughly) decides whether this triangle may fill the margin
        const cl = (v: number) => Math.max(0, Math.min(1, v));
        const near = [cl(l0), cl(l1), cl(l2)];
        const s = near[0]! + near[1]! + near[2]! || 1;
        l0 = near[0]! / s;
        l1 = near[1]! / s;
        l2 = near[2]! / s;
        const qx = l0 * A[0]! + l1 * B[0]! + l2 * C[0]!, qy = l0 * A[1]! + l1 * B[1]! + l2 * C[1]!;
        out = Math.hypot(qx - sx, qy - sy);
        if (out > pad) continue;
      }
      const i = py * S + px;
      if (out >= best[i]!) continue;
      if (best[i] === Infinity) covered += 1;
      best[i] = out;
      const x = l0 * P[ia * 3]! + l1 * P[ib * 3]! + l2 * P[ic * 3]!;
      const y = l0 * P[ia * 3 + 1]! + l1 * P[ib * 3 + 1]! + l2 * P[ic * 3 + 1]!;
      const z = l0 * P[ia * 3 + 2]! + l1 * P[ib * 3 + 2]! + l2 * P[ic * 3 + 2]!;
      const h = (dx: number, dy: number, dz: number) => quiltHeight(body, q, relief, x + dx, y + dy, z + dz);
      const gx = (h(T[0] * eps, T[1] * eps, T[2] * eps) - h(-T[0] * eps, -T[1] * eps, -T[2] * eps)) / (2 * eps);
      const gy = (h(Bt[0] * eps, Bt[1] * eps, Bt[2] * eps) - h(-Bt[0] * eps, -Bt[1] * eps, -Bt[2] * eps)) / (2 * eps);
      let nx = -gx, ny = -gy, nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl;
      ny /= nl;
      nz /= nl;
      normal[i * 4] = Math.round((nx * 0.5 + 0.5) * 255);
      normal[i * 4 + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normal[i * 4 + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      const s = quiltAt(body, q, x, y, z);
      let k = 0.62 + 0.38 * Math.sqrt(s.puff);
      k *= 1 - 0.35 * s.seam;
      let rr = colour[0]! * k, gg = colour[1]! * k, bb = colour[2]! * k;
      if (s.zip === 2) {
        rr = colour[0]! * 0.55;
        gg = colour[1]! * 0.55;
        bb = colour[2]! * 0.55;
      } else if (s.zip === 1) {
        // metal teeth: a cool grey, darker between the teeth
        const tooth = 0.75 + 0.25 * Math.cos((y / 0.003) * Math.PI * 2);
        rr = 120 * tooth;
        gg = 124 * tooth;
        bb = 132 * tooth;
      }
      base[i * 4] = rr;
      base[i * 4 + 1] = gg;
      base[i * 4 + 2] = bb;
    }
  }
  return { base, normal, covered: covered / (S * S) };
}

// ---------------------------------------------------------------------------------------------------------------- the garment

export interface MadeGarment {
  result: FitResult;
  /** the finished mesh (atlas UVs per corner), for the pictures */
  mesh: Mesh;
  quilt: QuiltShape;
}

/** Leg triangles under a skirt (between the crotch and a little above the hem): the thighs swing inside it, never through it. */
function skirtLegs(body: Body, hem: number): Uint8Array {
  const lm = body.lm;
  const flags = new Uint8Array(body.idx.length / 3);
  const top = skirtJoinHeight(body) + 0.02, low = hem + 0.035;
  for (let t = 0; t < flags.length; t += 1) {
    let ok = true;
    for (let k = 0; k < 3; k += 1) {
      const v = body.idx[t * 3 + k]!;
      const y = body.pos[v * 3 + 1]!;
      if (y > top || y < low || onArm(body, body.pos[v * 3]!, y, body.pos[v * 3 + 2]!)) ok = false;
    }
    flags[t] = ok ? 1 : 0;
  }
  return flags;
}

function withFlags(h: HiddenTriangles, extra: Uint8Array): HiddenTriangles {
  const flags = h.flags.slice();
  let hidden = 0;
  for (let t = 0; t < flags.length; t += 1) {
    if (extra[t]) flags[t] = 1;
    hidden += flags[t]!;
  }
  const bits = new Uint8Array(Math.ceil(flags.length / 8));
  for (let t = 0; t < flags.length; t += 1) if (flags[t]) bits[t >> 3]! |= 1 << (t & 7);
  return { count: h.count, mask: toBase64(bits), hidden, flags };
}

export function makeFromBody(body: Body, slot: Slot, prm: FitParams, progress: Progress = () => {}): MadeGarment {
  if (slot !== 'top' && slot !== 'bottom') throw new FitError('no_cloth', 'a garment made from the body is a top or a bottom');
  const ms: Record<string, number> = {};
  const notes: string[] = [];
  const lm = body.lm;
  const c = cuts(body, slot, prm);
  const t0 = Date.now();
  progress('region', 0.05);
  // ---- the body's surface in the garment's region (a margin past the cuts; the cuts themselves are exact planes)
  const surf = bodySurface(body);
  const M = 0.03;
  const skirtJoin = skirtJoinHeight(body);
  const withSkirt = slot === 'top' && c.hem < skirtJoin;
  const low = slot === 'top' ? (withSkirt ? skirtJoin : c.hem) : c.leg;
  const inRegion = (x: number, y: number, z: number) => {
    if (slot === 'top' && onArm(body, x, y, z)) return armAlong(body, x, y, z) <= c.sleeve + M;
    if (slot === 'bottom' && onArm(body, x, y, z)) return false;
    return y >= low - M && y <= c.upper + M;
  };
  const keepV = new Uint8Array(surf.pos.length / 3);
  for (let v = 0; v < keepV.length; v += 1) keepV[v] = inRegion(surf.pos[v * 3]!, surf.pos[v * 3 + 1]!, surf.pos[v * 3 + 2]!) ? 1 : 0;
  let m = filterFaces(surf, (t) => !!(keepV[surf.faces[t * 3]!] && keepV[surf.faces[t * 3 + 1]!] && keepV[surf.faces[t * 3 + 2]!]));
  m = clipPlane(m, [0, 1, 0], [0, c.upper, 0]);
  m = clipPlane(m, [0, -1, 0], [0, low, 0]);
  if (slot === 'top') {
    const a = lm.arm;
    for (const side of [1, -1]) {
      const dir = [a.dir[0] * side, a.dir[1], a.dir[2]];
      const at = [(a.origin[0] + a.dir[0] * c.sleeve) * side, a.origin[1] + a.dir[1] * c.sleeve, a.origin[2] + a.dir[2] * c.sleeve];
      m = clipPlane(m, dir, at);
    }
  }
  // the largest connected part (stray bits of the hands or the chin are not the garment)
  {
    const comp = faceComponents(m);
    let big = 0;
    comp.sizes.forEach((s, i) => {
      if (s > comp.sizes[big]!) big = i;
    });
    m = filterFaces(m, (t) => comp.label[t] === big);
  }
  m = dropSmallParts(m);
  if (triCount(m) === 0) throw new FitError('no_cloth', 'made from the body: the region is empty (check the cut heights)');
  notes.push(`body region: ${triCount(m)} triangles of the skin`);
  ms.region = Date.now() - t0;

  // ---- triangle budget: the skirt and the thick edges come on top of the body part
  progress('reduce', 0.2);
  const t1 = Date.now();
  const budget = prm.triangles;
  // the body is coarse (20,000 triangles for the whole woman): the region is cut finer first, then reduced to the budget, so the
  // triangles are even and small enough for the quilting and for a straight zipper in every pose
  while (triCount(m) < budget * 2) m = subdivide(m);
  let skirtRows = 0, skirtTris = 0;
  let body0 = simplifyMesh(m, budget);
  if (withSkirt) {
    const loop0 = bottomLoop(body0, low);
    if (loop0) {
      let per = 0;
      for (let i = 0; i < loop0.length; i += 1) {
        const a = loop0[i]!, b = loop0[(i + 1) % loop0.length]!;
        per += Math.hypot(body0.pos[a * 3]! - body0.pos[b * 3]!, body0.pos[a * 3 + 2]! - body0.pos[b * 3 + 2]!);
      }
      const edge = per / loop0.length;
      skirtRows = Math.max(2, Math.round((low - c.hem) / edge));
      skirtTris = skirtRows * loop0.length * 2;
      // the skirt comes out of the budget (the result never passes the app's limit: the thick edges get what room is left)
      const target = Math.min(Math.round((budget - skirtTris) * 1.02), LIMITS.maxTriangles - skirtTris);
      if (skirtTris > budget * 0.05 || triCount(body0) + skirtTris > LIMITS.maxTriangles) body0 = simplifyMesh(m, Math.max(2000, target));
    }
  }
  m = body0;
  ms.reduce = Date.now() - t1;
  // ---- the body's own weights: each vertex still lies on the skin, so its nearest body vertices are where it came from
  const baseSkin = skinWeights(m.pos, body, slot);
  const nBase = m.pos.length / 3;

  // ---- off the skin: along the body's normal by the clearance
  progress('offset', 0.3);
  const t2 = Date.now();
  const cl = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, dist: 0, gap: 0, face: 0 };
  const pos = m.pos.slice();
  for (let v = 0; v < nBase; v += 1) {
    const r = body.closest(pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!, cl, 0.05);
    if (!r) continue;
    const d = clearanceAt(slot, body, prm, pos[v * 3 + 1]!) - r.gap;
    pos[v * 3] = pos[v * 3]! + r.nx * d;
    pos[v * 3 + 1] = pos[v * 3 + 1]! + r.ny * d;
    pos[v * 3 + 2] = pos[v * 3 + 2]! + r.nz * d;
  }
  m = { ...m, pos };
  // ---- the skirt round both legs
  if (withSkirt) {
    const loop = bottomLoop(m, low);
    if (!loop) notes.push('skirt: the torso has no single bottom loop: none made');
    else {
      if (!skirtRows) skirtRows = Math.max(2, Math.round((low - c.hem) / 0.02));
      const sk = addSkirt(m, loop, body, prm, c.hem, skirtRows);
      m = sk.mesh;
      notes.push(`skirt: ${skirtRows} rows round both legs (${sk.added} triangles), flare ${(prm.flare * 100).toFixed(0)} cm per metre`);
    }
  }
  ms.offset = Date.now() - t2;

  // ---- smoothed over the body's hollows (the cloth bridges them), kept off the skin, no folds
  progress('fit', 0.4);
  const t3 = Date.now();
  const c2 = conform(m, body, slot, { ...prm, looseness: 1 }, (f) => progress('fit', 0.4 + f * 0.3));
  m = { ...m, pos: c2.pos };
  if (slot === 'top' && prm.drape > 0) {
    const moved = drape(m.pos, body, prm.drape);
    if (moved > 0.001) notes.push(`drape: up to ${(moved * 1000).toFixed(0)} mm out`);
  }
  // the owner's brush strokes, as on a fitted file
  applyStrokes(m, m.pos, body, prm.strokes, prm.ease * 0.5);
  if (prm.strokes.length) notes.push(`brush: ${prm.strokes.length} stroke(s)`);
  const folded = relaxFolds(m, m.pos, body, prm.ease * 0.9);
  ms.fit = Date.now() - t3;

  // ---- quilting in the geometry: the channels' crowns stand out by quiltDepth, the seams stay where they are
  const quilt = quiltShape(body, slot, prm);
  if (quilt.spacing > 0 && prm.quiltDepth > 0) {
    const vn = vertexNormals(m);
    for (let v = 0; v < m.pos.length / 3; v += 1) {
      const s = quiltAt(body, quilt, m.pos[v * 3]!, m.pos[v * 3 + 1]!, m.pos[v * 3 + 2]!);
      const d = prm.quiltDepth * (s.zip ? 0.3 : s.puff);
      for (let k = 0; k < 3; k += 1) m.pos[v * 3 + k] = m.pos[v * 3 + k]! + vn[v * 3 + k]! * d;
    }
    notes.push(`quilting: channels every ${(quilt.spacing * 100).toFixed(1)} cm, ${(prm.quiltDepth * 1000).toFixed(1)} mm in the geometry`);
  }

  // ---- the picture layout, then the thick edges (their picture is the cloth's next to them)
  progress('cut', 0.75);
  const t4 = Date.now();
  const atlas = makeAtlas(m);
  m = { ...m, uv: atlas.uv };
  notes.push(`atlas: ${atlas.charts} charts, ${(atlas.fill * 100).toFixed(0)}% of the picture`);
  if (prm.thickEdges) {
    const thick = prm.quiltSpacing > 0 ? THICKNESS.max : 0.004;
    const th = thickenEdges(m, thick, body, LIMITS.maxTriangles - triCount(m));
    m = th.mesh;
    if (th.added) notes.push(`thick edges: ${th.edges} edges rolled by up to ${(thick * 1000).toFixed(1)} mm in ${th.rows} row(s) (+${th.added} triangles)`);
    if (th.edges && th.rows < EDGE_ROWS) notes.push(`thick edges: ${th.rows ? 'fewer rows' : 'none'}: no room under the ${LIMITS.maxTriangles}-triangle limit`);
  }
  ms.cut = Date.now() - t4;

  // ---- hidden body triangles: what the garment covers (hide.ts), and under a skirt the thighs down to the hem
  progress('skin', 0.85);
  const t5 = Date.now();
  let hides = hiddenBodyTriangles(m, body, slot);
  if (withSkirt) hides = withFlags(hides, skirtLegs(body, c.hem));
  ms.hide = Date.now() - t5;

  // ---- weights: the body's own for the body part; the nearest for the skirt and the edge strips; the skirt rule below the crotch
  const t6 = Date.now();
  const nv = m.pos.length / 3;
  const rest = skinWeights(m.pos.subarray(nBase * 3), body, slot);
  let meshSkin: Skin = { joints: new Uint16Array(nv * 4), weights: new Float32Array(nv * 4) };
  meshSkin.joints.set(baseSkin.joints);
  meshSkin.weights.set(baseSkin.weights);
  meshSkin.joints.set(rest.joints, nBase * 4);
  meshSkin.weights.set(rest.weights, nBase * 4);
  if (slot === 'top') {
    const sk = skirtWeights(m, meshSkin, body);
    meshSkin = sk.skin;
    if (sk.blended) notes.push(`skirt weights: ${sk.blended} vertices below the crotch follow both thighs and the hips towards the centre`);
  }
  const r = toRender(m);
  const vn = vertexNormals(m);
  const nor = new Float32Array(r.pos.length);
  const joints = new Uint16Array(r.src.length * 4), weights = new Float32Array(r.src.length * 4);
  for (let i = 0; i < r.src.length; i += 1) {
    const v = r.src[i]!;
    nor.set(vn.subarray(v * 3, v * 3 + 3), i * 3);
    joints.set(meshSkin.joints.subarray(v * 4, v * 4 + 4), i * 4);
    weights.set(meshSkin.weights.subarray(v * 4, v * 4 + 4), i * 4);
  }
  ms.skin = Date.now() - t6;
  const gaps = gapStats(m.pos, body);
  progress('done', 1);
  const result: FitResult = {
    slot,
    pos: r.pos,
    nor,
    uv: r.uv!,
    index: r.index,
    joints,
    weights,
    gap: Float32Array.from(r.src, (v) => gaps.perVertex[v]!),
    uvMode: 'atlas',
    hides,
    report: {
      triangles: triCount(m),
      vertices: r.pos.length / 3,
      openings: rims(m).map((x) => x.perimeter),
      holesClosed: 0,
      gapMeanMm: gaps.mean,
      gap95Mm: gaps.p95,
      inside: gaps.inside,
      folded,
      hiddenBodyTriangles: hides.hidden,
      notes,
      ms,
    },
  };
  return { result, mesh: m, quilt };
}
