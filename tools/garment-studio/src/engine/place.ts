/**
 * Automatic placement: the garment file (any size, any position, sleeves or legs at any angle) is moved onto the body.
 *
 * Tops and trousers are retargeted like a skeleton: the garment's own landmarks are found in its outline (hem, armpits, sleeve
 * roots and ends; waist, crotch, leg roots and ends), the garment is scaled uniformly by its chest (hip) width against the body's,
 * then every sleeve (leg) is turned about its root onto the body's arm (leg) axis and its cross-section is brought into a sensible
 * range round the limb, blended smoothly into the torso. The fit stage (`fit.ts`) then lays the cloth on the skin.
 * Shoes and hair are rigid: scaled and moved as one piece (shoes onto each foot, a single shoe mirrored for the other foot).
 */
import type { Body } from './body.ts';
import { bounds, faceComponents, filterFaces, percentile, smoothstep, type Mesh } from './mesh.ts';
import { FitError, type FitParams, type Slot } from './params.ts';

type V3 = [number, number, number];

export interface Placement {
  mesh: Mesh;
  /** what was found in the file (garment space after the uniform scale), for the studio's report */
  notes: string[];
  /** the automatic uniform scale (before the owner's multiplier) */
  autoScale: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Rotation matrix (row-major 3x3) turning unit vector a onto unit vector b. */
function rotationBetween(a: V3, b: V3): number[] {
  const v = cross(a, b);
  const c = dot(a, b);
  if (c < -0.9999) {
    // opposite: half a turn about any axis square to a
    const ax = norm(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]));
    return axisAngle(ax, Math.PI);
  }
  const k = 1 / (1 + c);
  return [
    v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1],
    v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0],
    v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c,
  ];
}

function axisAngle(axis: V3, angle: number): number[] {
  const [x, y, z] = norm(axis);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

const apply = (m: number[], v: V3): V3 => [m[0]! * v[0] + m[1]! * v[1] + m[2]! * v[2], m[3]! * v[0] + m[4]! * v[1] + m[5]! * v[2], m[6]! * v[0] + m[7]! * v[1] + m[8]! * v[2]];
const mul = (a: number[], b: number[]): number[] => {
  const o = new Array<number>(9).fill(0);
  for (let r = 0; r < 3; r += 1) for (let c = 0; c < 3; c += 1) for (let k = 0; k < 3; k += 1) o[r * 3 + c] += a[r * 3 + k]! * b[k * 3 + c]!;
  return o;
};

/** Garment space: turned by rotY, centred in x and z, standing on y = 0. */
function normalise(m: Mesh, rotY: number): Float64Array {
  const p = m.pos.slice();
  const a = (rotY * Math.PI) / 180;
  const c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i]!, z = p[i + 2]!;
    p[i] = c * x + s * z;
    p[i + 2] = -s * x + c * z;
  }
  const b = bounds(p);
  const cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2;
  for (let i = 0; i < p.length; i += 3) {
    p[i] = p[i]! - cx;
    p[i + 1] = p[i + 1]! - b.min[1];
    p[i + 2] = p[i + 2]! - cz;
  }
  return p;
}

/**
 * Lowest and highest y per column of x on one side (columns of `col` metres from x = 0 outwards). The edges are walked in steps
 * shorter than a column, so a coarse file (vertices further apart than a column) leaves no empty column inside the cloth.
 */
function outline(p: Float64Array, faces: Uint32Array, side: 1 | -1, col: number, cols: number) {
  const low = new Float64Array(cols).fill(Infinity);
  const high = new Float64Array(cols).fill(-Infinity);
  const zSum = new Float64Array(cols);
  const count = new Uint32Array(cols);
  const add = (xRaw: number, y: number, z: number, counted: boolean) => {
    const x = xRaw * side;
    if (x < 0) return;
    const c = Math.floor(x / col);
    if (c >= cols) return;
    if (y < low[c]!) low[c] = y;
    if (y > high[c]!) high[c] = y;
    if (!counted) return;
    zSum[c] = zSum[c]! + z;
    count[c] = count[c]! + 1;
  };
  // vertices carry the counts (how much cloth lies in a column); edge samples only fill the outline
  for (let i = 0; i < p.length; i += 3) add(p[i]!, p[i + 1]!, p[i + 2]!, true);
  for (let t = 0; t < faces.length; t += 3) for (let k = 0; k < 3; k += 1) {
    const a = faces[t + k]! * 3, b = faces[t + ((k + 1) % 3)]! * 3;
    if (a > b) continue;
    const steps = Math.ceil(Math.abs(p[b]! - p[a]!) / (col * 0.5));
    for (let j = 1; j < steps; j += 1) {
      const f = j / steps;
      add(p[a]! + (p[b]! - p[a]!) * f, p[a + 1]! + (p[b + 1]! - p[a + 1]!) * f, 0, false);
    }
  }
  return { low, high, zSum, count };
}

interface Limb {
  root: V3;
  end: V3;
  radius: number;
  side: 1 | -1;
}

/** Mean distance from the axis root->end of the points in the first part of the limb. */
function limbRadius(p: Float64Array, root: V3, end: V3, member: (i: number) => boolean, from: number, to: number): number {
  const d = norm(sub(end, root));
  const L = len(sub(end, root));
  let sum = 0, n = 0;
  for (let i = 0; i < p.length / 3; i += 1) {
    if (!member(i)) continue;
    const v: V3 = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
    const r = sub(v, root);
    const t = dot(r, d);
    if (t < L * from || t > L * to) continue;
    sum += len(sub(r, [d[0] * t, d[1] * t, d[2] * t]));
    n += 1;
  }
  return n ? sum / n : L * 0.15;
}

/**
 * Turns the limb (garment space, already at body scale) onto the body's limb axis. Blend weight: 0 on the torso, 1 along the limb
 * (by the distance along the limb's axis past its root, and by the distance from the axis).
 */
function retargetLimb(p: Float64Array, limb: Limb, bodyOrigin: V3, bodyDir: V3, opts: { extraAngle: number; radiusScale: (r: number) => number; maxLength: number; up: V3; member: (i: number) => boolean }): string {
  const dirG = norm(sub(limb.end, limb.root));
  let rot = rotationBetween(dirG, bodyDir);
  if (opts.extraAngle) {
    // + turns the limb up (arms) or outwards (legs): about the axis square to the limb and the given up/out direction
    const ax = norm(cross(bodyDir, opts.up));
    rot = mul(axisAngle(ax, (-opts.extraAngle * Math.PI) / 180), rot);
  }
  const dirB = apply(rot, dirG);
  // the root moves onto the body's axis line (square to it)
  const r0 = sub(limb.root, bodyOrigin);
  const along = dot(r0, dirB);
  const target: V3 = [bodyOrigin[0] + dirB[0] * along, bodyOrigin[1] + dirB[1] * along, bodyOrigin[2] + dirB[2] * along];
  const shift = sub(target, limb.root);
  const L = len(sub(limb.end, limb.root));
  const k = opts.radiusScale(limb.radius);
  // limit the length: the end may not pass the body's end of the limb (wrist, ankle)
  const endAlong = along + L;
  const squeeze = endAlong > opts.maxLength ? Math.max(0.3, (opts.maxLength - along) / L) : 1;
  const r = limb.radius;
  // the blend from torso to limb is long enough that moving the root onto the body's axis never shears the cloth (a shift of a
  // few centimetres over a short blend folds the two layers of a thick shell through each other)
  const blend = Math.max(1.1 * r, 3 * len(shift), 0.3 * L);
  const start = -0.35 * r;
  for (let i = 0; i < p.length / 3; i += 1) {
    if (!opts.member(i)) continue;
    const v: V3 = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
    const rel = sub(v, limb.root);
    const t = dot(rel, dirG);
    const perp = sub(rel, [dirG[0] * t, dirG[1] * t, dirG[2] * t]);
    const dPerp = len(perp);
    const w = smoothstep((t - start) / blend) * (1 - smoothstep((dPerp - 2.4 * r) / (0.8 * r)));
    if (w <= 0) continue;
    const tt = t > 0 ? t * squeeze : t;
    const local: V3 = [dirG[0] * tt + perp[0] * k, dirG[1] * tt + perp[1] * k, dirG[2] * tt + perp[2] * k];
    const moved = apply(rot, local);
    const out: V3 = [limb.root[0] + shift[0] + moved[0], limb.root[1] + shift[1] + moved[1], limb.root[2] + shift[2] + moved[2]];
    p[i * 3] = v[0] + (out[0] - v[0]) * w;
    p[i * 3 + 1] = v[1] + (out[1] - v[1]) * w;
    p[i * 3 + 2] = v[2] + (out[2] - v[2]) * w;
  }
  const angle = (Math.acos(Math.max(-1, Math.min(1, dot(dirG, bodyDir)))) * 180) / Math.PI;
  return `${limb.side > 0 ? 'left' : 'right'} limb turned ${angle.toFixed(0)}°, moved ${(len(shift) * 1000).toFixed(0)} mm onto the axis, cross-section x${k.toFixed(2)}${squeeze < 1 ? `, shortened to ${(squeeze * 100).toFixed(0)}%` : ''}`;
}

/**
 * The cloth's cross-section at height y: where its edges cross the plane (plus the vertices within `band` of it), as |x| and z.
 * Edge crossings make the measure independent of how coarse the file is: a mesh whose rows of vertices skip the height still counts.
 */
function slice(p: Float64Array, faces: Uint32Array, y: number, band: number, keep: (x: number) => boolean = () => true) {
  const xs: number[] = [];
  const zs: number[] = [];
  const add = (x: number, z: number) => {
    if (!keep(x)) return;
    xs.push(Math.abs(x));
    zs.push(z);
  };
  for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i + 1]! - y) <= band) add(p[i]!, p[i + 2]!);
  for (let t = 0; t < faces.length; t += 3) for (let k = 0; k < 3; k += 1) {
    const a = faces[t + k]! * 3, b = faces[t + ((k + 1) % 3)]! * 3;
    // each edge once (the smaller vertex first); a shared edge is met from both triangles, which only repeats a sample
    if (a > b) continue;
    const ya = p[a + 1]! - y, yb = p[b + 1]! - y;
    if ((ya < 0) === (yb < 0) || ya === yb) continue;
    const f = ya / (ya - yb);
    add(p[a]! + (p[b]! - p[a]!) * f, p[a + 2]! + (p[b + 2]! - p[a + 2]!) * f);
  }
  return { xs, zs };
}

function scaleAbout(p: Float64Array, s: number, sx: number, sz: number, from: V3, to: V3): void {
  for (let i = 0; i < p.length; i += 3) {
    p[i] = (p[i]! - from[0]) * s * sx + to[0];
    p[i + 1] = (p[i + 1]! - from[1]) * s + to[1];
    p[i + 2] = (p[i + 2]! - from[2]) * s * sz + to[2];
  }
}

const mirrorX = (v: V3): V3 => [-v[0], v[1], v[2]];

function placeTop(m: Mesh, body: Body, prm: FitParams): Placement {
  const lm = body.lm;
  const p = normalise(m, prm.rotY);
  const notes: string[] = [];
  const b = bounds(p);
  const H = b.max[1];
  const halfW = Math.max(-b.min[0], b.max[0]);
  // hem: lowest points of the middle
  const mid: number[] = [];
  for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]!) < 0.15 * halfW) mid.push(p[i + 1]!);
  const hemY = percentile(mid, 0.02);
  const col = H / 120;
  const cols = Math.ceil(halfW / col) + 1;
  const limbs: Limb[] = [];
  let armpitXs = 0, shoulderYs = 0, armpitYs = 0;
  for (const side of [1, -1] as const) {
    const o = outline(p, m.faces, side, col, cols);
    let jump = 1;
    while (jump < cols && !(o.low[jump]! > hemY + 0.12 * H)) jump += 1;
    let ac = jump;
    const lookTo = Math.min(cols - 1, jump + Math.round((0.08 * H) / col));
    for (let c = jump; c <= lookTo; c += 1) if (Number.isFinite(o.low[c]!) && o.low[c]! > o.low[ac]!) ac = c;
    const ax = (ac + 0.5) * col;
    let beyond = 0;
    for (let c = ac + 2; c < cols; c += 1) beyond += o.count[c]!;
    armpitXs += ax / 2;
    if (beyond < 0.02 * (p.length / 3) || !Number.isFinite(o.low[ac]!)) {
      // no sleeve on this side (sleeveless): the torso's top corner stands in for the armpit
      let last = jump - 1;
      while (last > 0 && !Number.isFinite(o.high[last]!)) last -= 1;
      shoulderYs += o.high[Math.max(0, last - 1)]! / 2;
      armpitYs += (hemY + 0.7 * H) / 2;
      notes.push(`${side > 0 ? 'left' : 'right'}: no sleeve`);
      continue;
    }
    const lowA = o.low[ac]!, highA = o.high[ac]!;
    shoulderYs += highA / 2;
    armpitYs += lowA / 2;
    const root: V3 = [side * ax, (lowA + highA) / 2, o.count[ac]! ? o.zSum[ac]! / o.count[ac]! : 0];
    // the sleeve's end: the farthest points out
    const xs: number[] = [];
    for (let i = 0; i < p.length; i += 3) if (p[i]! * side > ax) xs.push(p[i]! * side);
    const far = percentile(xs, 0.995);
    const end: V3 = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < p.length; i += 3) if (p[i]! * side >= far) {
      end[0] += p[i]!;
      end[1] += p[i + 1]!;
      end[2] += p[i + 2]!;
      n += 1;
    }
    end[0] /= n;
    end[1] /= n;
    end[2] /= n;
    const radius = limbRadius(p, root, end, (i) => p[i * 3]! * side > ax, 0.1, 0.4);
    limbs.push({ root, end, radius, side });
  }
  // chest width just under the armpits (the middle block only)
  const chestG = armpitYs - 0.05 * H;
  const { xs, zs } = slice(p, m.faces, chestG, 0.012 * H, (x) => Math.abs(x) <= armpitXs * 0.98);
  const chestHalfW = percentile(xs, 0.98);
  if (!(chestHalfW > 0)) throw new FitError('no_chest', 'placement: no chest found in the file (is it a top?)');
  const zLo = percentile(zs, 0.02), zHi = percentile(zs, 0.98);
  const autoScale = (lm.chestHalfWidth + 0.022) / chestHalfW;
  const s = autoScale * prm.scale;
  const depthNow = ((zHi - zLo) / 2) * s;
  const sz = Math.min(1.35, Math.max(0.7, (lm.chestHalfDepth + 0.02) / depthNow)) * prm.depthScale;
  const from: V3 = [0, shoulderYs, (zLo + zHi) / 2];
  const to: V3 = [prm.offsetX, lm.shoulderTopY + 0.01 + prm.offsetY, lm.chestZ + prm.offsetZ];
  scaleAbout(p, s, prm.widthScale, sz, from, to);
  const T = (v: V3): V3 => [(v[0] - from[0]) * s * prm.widthScale + to[0], (v[1] - from[1]) * s + to[1], (v[2] - from[2]) * s * sz + to[2]];
  notes.push(`scale ${s.toFixed(3)} (chest ${(chestHalfW * 2).toFixed(3)} file units -> ${((lm.chestHalfWidth + 0.022) * 2).toFixed(3)} m), depth x${sz.toFixed(2)}`);
  for (const limb of (globalThis as { NO_LIMBS?: boolean }).NO_LIMBS ? [] : limbs) {
    const tl: Limb = { root: T(limb.root), end: T(limb.end), radius: limb.radius * s, side: limb.side };
    const origin = limb.side > 0 ? lm.arm.origin : mirrorX(lm.arm.origin);
    const dir = limb.side > 0 ? lm.arm.dir : mirrorX(lm.arm.dir);
    const ar = lm.armRadius;
    notes.push(retargetLimb(p, tl, origin, dir, {
      extraAngle: prm.limbAngle,
      radiusScale: (r) => Math.max((ar * 1.18) / r, Math.min(1, (ar * 2.0) / r)) * prm.limbScale,
      maxLength: lm.arm.length - 0.012,
      up: [0, 1, 0],
      member: (i) => p[i * 3]! * limb.side > 0,
    }));
  }
  if (prm.lengthScale !== 1) {
    // the body block below the armpits only: sleeves stand above this level in the T-pose
    const a = lm.armpitY - 0.03;
    const reach = lm.armpitX + 0.08;
    for (let i = 0; i < p.length; i += 3) {
      const y = p[i + 1]!;
      if (y < a && Math.abs(p[i]!) < reach) p[i + 1] = a - (a - y) * prm.lengthScale;
    }
    notes.push(`length below the armpits x${prm.lengthScale.toFixed(2)}`);
  }
  return { mesh: { pos: p, faces: m.faces, uv: m.uv }, notes, autoScale };
}

function placeBottom(m: Mesh, body: Body, prm: FitParams): Placement {
  const lm = body.lm;
  const p = normalise(m, prm.rotY);
  const notes: string[] = [];
  const b = bounds(p);
  const H = b.max[1];
  const halfW = Math.max(-b.min[0], b.max[0]);
  const ys: number[] = [];
  for (let i = 1; i < p.length; i += 3) ys.push(p[i]!);
  const waistY = percentile(ys, 0.995);
  // crotch: lowest point of the middle column
  let crotchY = Infinity;
  for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]!) < 0.02 * halfW) crotchY = Math.min(crotchY, p[i + 1]!);
  const isSkirt = !(crotchY > 0.08 * H);
  if (isSkirt) {
    crotchY = 0.6 * H;
    notes.push('no gap between the legs: treated as a skirt (no leg turn)');
  }
  const hipG = crotchY + 0.35 * (waistY - crotchY);
  const { xs, zs } = slice(p, m.faces, hipG, 0.012 * H);
  const hipHalfW = percentile(xs, 0.98);
  if (!(hipHalfW > 0)) throw new FitError('no_hips', 'placement: no hips found in the file (is it a bottom?)');
  const zLo = percentile(zs, 0.02), zHi = percentile(zs, 0.98);
  const autoScale = (lm.hipHalfWidth + 0.018) / hipHalfW;
  const s = autoScale * prm.scale;
  const depthNow = ((zHi - zLo) / 2) * s;
  const bodyHipDepth = lm.hipHalfWidth * 0.75;
  const sz = Math.min(1.35, Math.max(0.7, (bodyHipDepth + 0.02) / depthNow)) * prm.depthScale;
  const from: V3 = [0, crotchY, (zLo + zHi) / 2];
  const to: V3 = [prm.offsetX, lm.crotchY - 0.02 + prm.offsetY, lm.hipZ + prm.offsetZ];
  scaleAbout(p, s, prm.widthScale, sz, from, to);
  const c = to[1];
  const L = prm.lengthScale;
  const stretch = (y: number): number => (y < c ? c - (c - y) * L : y);
  if (L !== 1) for (let i = 1; i < p.length; i += 3) p[i] = stretch(p[i]!);
  const T = (v: V3): V3 => [(v[0] - from[0]) * s * prm.widthScale + to[0], stretch((v[1] - from[1]) * s + to[1]), (v[2] - from[2]) * s * sz + to[2]];
  if (L !== 1) notes.push(`length below the crotch x${L.toFixed(2)}`);
  notes.push(`scale ${s.toFixed(3)} (hips ${(hipHalfW * 2).toFixed(3)} file units -> ${((lm.hipHalfWidth + 0.018) * 2).toFixed(3)} m), depth x${sz.toFixed(2)}`);
  if (isSkirt) return { mesh: { pos: p, faces: m.faces, uv: m.uv }, notes, autoScale };
  // legs, measured in the original garment space then moved by T
  const q = normalise(m, prm.rotY);
  for (const side of [1, -1] as const) {
    const root: V3 = [0, 0, 0];
    let n = 0;
    const legYs: number[] = [];
    for (let i = 0; i < q.length; i += 3) {
      if (q[i]! * side <= 0) continue;
      const y = q[i + 1]!;
      if (y < crotchY) legYs.push(y);
      if (y < crotchY - 0.05 * H && y > crotchY - 0.1 * H) {
        root[0] += q[i]!;
        root[1] += y;
        root[2] += q[i + 2]!;
        n += 1;
      }
    }
    if (!n) continue;
    root[0] /= n;
    root[1] /= n;
    root[2] /= n;
    const bottomY = percentile(legYs, 0.02);
    const end: V3 = [0, 0, 0];
    let ne = 0;
    for (let i = 0; i < q.length; i += 3) if (q[i]! * side > 0 && q[i + 1]! <= bottomY) {
      end[0] += q[i]!;
      end[1] += q[i + 1]!;
      end[2] += q[i + 2]!;
      ne += 1;
    }
    end[0] /= ne;
    end[1] /= ne;
    end[2] /= ne;
    // the root stands at the crotch height (where the leg tube starts)
    const d = norm(sub(end, root));
    const back = (root[1] - crotchY) / (d[1] || -1);
    const rootAtCrotch: V3 = [root[0] - d[0] * back, crotchY, root[2] - d[2] * back];
    const radius = limbRadius(q, rootAtCrotch, end, (i) => q[i * 3]! * side > 0 && q[i * 3 + 1]! < crotchY, 0.05, 0.3);
    const tl: Limb = { root: T(rootAtCrotch), end: T(end), radius: radius * s, side };
    const origin = side > 0 ? lm.leg.origin : mirrorX(lm.leg.origin);
    const dir = side > 0 ? lm.leg.dir : mirrorX(lm.leg.dir);
    const tr = lm.thighRadius;
    // the leg's end: not below the ankle (the hem then rests on the shoe)
    const lowest = Math.max(0.03, lm.ankleY - 0.03);
    const maxLength = (origin[1] - lowest) / -dir[1];
    notes.push(retargetLimb(p, tl, origin, dir, {
      extraAngle: prm.limbAngle,
      radiusScale: (r) => Math.max((tr * 1.12) / r, Math.min(1, (tr * 2.2) / r)) * prm.limbScale,
      maxLength,
      up: [side, 0, 0],
      member: (i) => p[i * 3]! * side > 0,
    }));
  }
  return { mesh: { pos: p, faces: m.faces, uv: m.uv }, notes, autoScale };
}

/** One rigid shoe: its heel-to-toe axis in the floor plane, lateral axis, sole height and length. */
function shoeFrame(p: Float64Array, ids: number[]) {
  let cx = 0, cz = 0;
  for (const v of ids) {
    cx += p[v * 3]!;
    cz += p[v * 3 + 2]!;
  }
  cx /= ids.length;
  cz /= ids.length;
  let sxx = 0, sxz = 0, szz = 0;
  for (const v of ids) {
    const dx = p[v * 3]! - cx, dz = p[v * 3 + 2]! - cz;
    sxx += dx * dx;
    sxz += dx * dz;
    szz += dz * dz;
  }
  const ang = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  let dir: V3 = [Math.cos(ang), 0, Math.sin(ang)];
  // the toe is the lower end (the heel carries the collar)
  let tMin = Infinity, tMax = -Infinity;
  for (const v of ids) {
    const t = (p[v * 3]! - cx) * dir[0] + (p[v * 3 + 2]! - cz) * dir[2];
    tMin = Math.min(tMin, t);
    tMax = Math.max(tMax, t);
  }
  let hiA = -Infinity, hiB = -Infinity;
  const L = tMax - tMin;
  for (const v of ids) {
    const t = (p[v * 3]! - cx) * dir[0] + (p[v * 3 + 2]! - cz) * dir[2];
    if (t < tMin + 0.2 * L) hiA = Math.max(hiA, p[v * 3 + 1]!);
    if (t > tMax - 0.2 * L) hiB = Math.max(hiB, p[v * 3 + 1]!);
  }
  if (hiB > hiA) {
    dir = [-dir[0], 0, -dir[2]];
    [tMin, tMax] = [-tMax, -tMin];
  }
  let wMin = Infinity, wMax = -Infinity, yMin = Infinity;
  for (const v of ids) {
    const w = -(p[v * 3]! - cx) * dir[2] + (p[v * 3 + 2]! - cz) * dir[0];
    wMin = Math.min(wMin, w);
    wMax = Math.max(wMax, w);
    yMin = Math.min(yMin, p[v * 3 + 1]!);
  }
  return { cx, cz, dir, tMin, tMax, wMin, wMax, yMin };
}

function placeShoes(m: Mesh, body: Body, prm: FitParams): Placement {
  const notes: string[] = [];
  let mesh: Mesh = { pos: normalise(m, prm.rotY), faces: m.faces, uv: m.uv };
  // split the file into the left (x > 0) and right shoe by its connected parts
  const { label, sizes } = faceComponents(mesh);
  const cent = sizes.map(() => [0, 0] as [number, number]);
  for (let t = 0; t < label.length; t += 1) {
    const c = cent[label[t]!]!;
    c[0] += mesh.pos[mesh.faces[t * 3]! * 3]!;
    c[1] += 1;
  }
  const sideOf = cent.map((c) => (c[0] / c[1] > 0 ? 1 : -1));
  const leftTris = sizes.reduce((a, n, i) => a + (sideOf[i] === 1 ? n : 0), 0);
  const rightTris = sizes.reduce((a, n, i) => a + (sideOf[i] === -1 ? n : 0), 0);
  const pair = Math.min(leftTris, rightTris) > 0.25 * Math.max(leftTris, rightTris);
  let left: Mesh, right: Mesh;
  if (pair) {
    left = filterFaces(mesh, (t) => sideOf[label[t]!] === 1);
    right = filterFaces(mesh, (t) => sideOf[label[t]!] === -1);
    notes.push(`a pair: ${leftTris} + ${rightTris} triangles`);
  } else {
    left = mesh;
    right = mirror(mesh);
    notes.push('one shoe: mirrored for the other foot');
  }
  const pieces: Mesh[] = [];
  let autoScale = 0;
  const frames = [left, right].map((piece) => {
    const ids = Array.from({ length: piece.pos.length / 3 }, (_, i) => i);
    return shoeFrame(piece.pos, ids);
  });
  const foot = body.lm.feet;
  const shoeLen = (frames[0]!.tMax - frames[0]!.tMin + frames[1]!.tMax - frames[1]!.tMin) / 2;
  const footLen = (foot[0].toe - foot[0].heel + foot[1].toe - foot[1].heel) / 2;
  autoScale = (footLen * 1.04 + 0.022) / shoeLen;
  const s = autoScale * prm.scale;
  notes.push(`scale ${s.toFixed(3)} (shoe ${shoeLen.toFixed(3)} file units -> ${(shoeLen * s).toFixed(3)} m, foot ${footLen.toFixed(3)} m)`);
  [left, right].forEach((piece, i) => {
    const f = frames[i]!;
    const ft = foot[i]!;
    const width = (f.wMax - f.wMin) * s;
    // never narrower than the foot (plus the shoe's walls)
    const ws = Math.max(1, (ft.halfWidth * 2 * 1.05 + 0.012) / width) * prm.widthScale;
    const fd = ft.dir;
    const fl: V3 = [fd[2], 0, -fd[0]];
    const side = i === 0 ? 1 : -1;
    const ox = ft.centre[0] + fd[0] * (ft.heel - 0.012) + prm.offsetX * side;
    const oz = ft.centre[2] + fd[2] * (ft.heel - 0.012) + prm.offsetZ;
    const p = piece.pos.slice();
    for (let v = 0; v < p.length; v += 3) {
      const dx = p[v]! - f.cx, dz = p[v + 2]! - f.cz;
      const t = dx * f.dir[0] + dz * f.dir[2];
      const w = -dx * f.dir[2] + dz * f.dir[0];
      const tt = (t - f.tMin) * s;
      const ww = (w - (f.wMin + f.wMax) / 2) * s * ws;
      p[v] = ox + fd[0] * tt - fl[0] * ww;
      p[v + 1] = (p[v + 1]! - f.yMin) * s + prm.offsetY;
      p[v + 2] = oz + fd[2] * tt - fl[2] * ww;
    }
    if (ws !== 1) notes.push(`${side > 0 ? 'left' : 'right'} shoe widened x${ws.toFixed(2)}`);
    pieces.push({ pos: p, faces: piece.faces, uv: piece.uv });
  });
  mesh = joinMeshes(pieces);
  return { mesh, notes, autoScale };
}

function placeHair(m: Mesh, body: Body, prm: FitParams): Placement {
  const lm = body.lm;
  const p = normalise(m, prm.rotY);
  const b = bounds(p);
  const width = b.max[0] - b.min[0];
  const autoScale = (lm.headHalfWidth * 2 * 1.2 + 0.01) / width;
  const s = autoScale * prm.scale;
  const top = b.max[1];
  const zc = (b.min[2] + b.max[2]) / 2;
  for (let i = 0; i < p.length; i += 3) {
    p[i] = p[i]! * s * prm.widthScale + prm.offsetX;
    p[i + 1] = (p[i + 1]! - top) * s * prm.lengthScale + lm.headTopY + 0.012 + prm.offsetY;
    p[i + 2] = (p[i + 2]! - zc) * s * prm.depthScale + lm.headZ - 0.012 + prm.offsetZ;
  }
  return { mesh: { pos: p, faces: m.faces, uv: m.uv }, notes: [`scale ${s.toFixed(3)} (width ${width.toFixed(3)} file units -> ${(width * s).toFixed(3)} m)`], autoScale };
}

export function mirror(m: Mesh): Mesh {
  const pos = m.pos.slice();
  for (let i = 0; i < pos.length; i += 3) pos[i] = -pos[i]!;
  const faces = m.faces.slice();
  const uv = m.uv ? m.uv.slice() : null;
  for (let t = 0; t < faces.length; t += 3) {
    const a = faces[t + 1]!;
    faces[t + 1] = faces[t + 2]!;
    faces[t + 2] = a;
    if (uv) {
      const u = uv[t * 2 + 2]!, v = uv[t * 2 + 3]!;
      uv[t * 2 + 2] = uv[t * 2 + 4]!;
      uv[t * 2 + 3] = uv[t * 2 + 5]!;
      uv[t * 2 + 4] = u;
      uv[t * 2 + 5] = v;
    }
  }
  return { pos, faces, uv };
}

export function joinMeshes(parts: Mesh[]): Mesh {
  const nv = parts.reduce((a, m) => a + m.pos.length, 0);
  const nf = parts.reduce((a, m) => a + m.faces.length, 0);
  const pos = new Float64Array(nv);
  const faces = new Uint32Array(nf);
  const withUv = parts.every((m) => m.uv);
  const uv = withUv ? new Float32Array(nf * 2) : null;
  let po = 0, fo = 0;
  for (const m of parts) {
    pos.set(m.pos, po);
    for (let i = 0; i < m.faces.length; i += 1) faces[fo + i] = m.faces[i]! + po / 3;
    if (uv && m.uv) uv.set(m.uv, fo * 2);
    po += m.pos.length;
    fo += m.faces.length;
  }
  return { pos, faces, uv };
}

export function place(slot: Slot, m: Mesh, body: Body, prm: FitParams): Placement {
  switch (slot) {
    case 'top':
      return placeTop(m, body, prm);
    case 'bottom':
      return placeBottom(m, body, prm);
    case 'shoes':
      return placeShoes(m, body, prm);
    case 'hair':
      return placeHair(m, body, prm);
  }
}
