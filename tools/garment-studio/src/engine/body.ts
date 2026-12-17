/**
 * The fixed body a garment is fitted to (the woman's or the man's Meshy model, 1.9 m tall, feet at y = 0, arms out in a T):
 * its surface for nearest-point queries (a BVH), its skin (joints and weights per vertex), the bind positions of its joints and
 * the landmarks the automatic placement aims at (shoulders, armpits, arm and leg axes, hips, crotch, feet, head), all measured
 * from the model itself.
 */
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import { invert, readAccessor, readGlb, type Glb, type GltfDoc } from './glb.ts';
import { pca, percentile, rng } from './mesh.ts';

export type Sex = 'female' | 'male';

export interface Axis {
  origin: [number, number, number];
  dir: [number, number, number];
  length: number;
}

export interface FootBox {
  min: [number, number, number];
  max: [number, number, number];
  /** heel-to-toe direction in the floor plane (unit, y = 0) */
  dir: [number, number, number];
  centre: [number, number, number];
  /** heel and toe tip along `dir`, measured from `centre` */
  heel: number;
  toe: number;
  /** half width square to `dir` */
  halfWidth: number;
}

export interface Landmarks {
  /** |x| where the arm leaves the torso (front outline), the armpit's height and the shoulder's top there */
  armpitX: number;
  armpitY: number;
  shoulderTopY: number;
  /** the left arm: shoulder joint -> wrist (the right arm mirrors it) */
  arm: Axis;
  armRadius: number;
  /** chest just under the armpits */
  chestY: number;
  chestHalfWidth: number;
  chestHalfDepth: number;
  chestZ: number;
  waistY: number;
  neckY: number;
  headTopY: number;
  eyeY: number;
  headZ: number;
  headHalfWidth: number;
  headHalfDepth: number;
  hipsY: number;
  crotchY: number;
  hipY: number;
  hipHalfWidth: number;
  hipZ: number;
  /** the left leg: hip joint -> ankle */
  leg: Axis;
  thighRadius: number;
  kneeY: number;
  ankleY: number;
  /** left foot (x > 0) and right foot */
  feet: [FootBox, FootBox];
}

export interface Closest {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  dist: number;
  /** signed distance along the surface normal (negative inside) */
  gap: number;
  face: number;
}

export interface Body {
  sex: Sex;
  glb: Glb;
  pos: Float32Array;
  nor: Float32Array;
  idx: Uint32Array;
  joints: Uint32Array;
  weights: Float32Array;
  /** names of the skin's joints in skin order, without the "mixamorig:" prefix */
  jointNames: string[];
  jointIndex: Map<string, number>;
  /** bind-pose world position of every skin joint */
  jointPos: Float64Array;
  /** the joint with the largest weight, per vertex */
  dominant: Uint8Array;
  lm: Landmarks;
  /** surface samples with normals (front outline and slices) */
  samples: Float32Array;
  sampleNormals: Float32Array;
  closest(x: number, y: number, z: number, out: Closest, maxDist?: number): Closest | null;
  /** the k nearest body vertices (indexes), nearest first */
  nearest(x: number, y: number, z: number, k: number): number[];
  joint(name: string): [number, number, number];
}

/** Eye height of each model (rest pose), from the app's face landmarks (`creator3d/engine/faceLandmarks.ts`). */
const EYE_Y: Record<Sex, number> = { female: 1.75673, male: 1.75383 };

export function loadBody(sex: Sex, bytes: Uint8Array): Body {
  const glb = readGlb(bytes);
  const doc: GltfDoc = glb.doc;
  const prim = doc.meshes![0]!.primitives[0]!;
  const pos = Float32Array.from(readAccessor(glb, prim.attributes.POSITION!).data);
  const nor = Float32Array.from(readAccessor(glb, prim.attributes.NORMAL!).data);
  const idx = Uint32Array.from(readAccessor(glb, prim.indices!).data);
  const joints = Uint32Array.from(readAccessor(glb, prim.attributes.JOINTS_0!).data);
  const weights = Float32Array.from(readAccessor(glb, prim.attributes.WEIGHTS_0!).data);
  const skin = doc.skins![0]!;
  const jointNames = skin.joints.map((n) => (doc.nodes[n]!.name ?? '').replace(/^mixamorig:?/, ''));
  const jointIndex = new Map(jointNames.map((n, i) => [n, i]));
  const ibm = readAccessor(glb, skin.inverseBindMatrices!).data;
  const jointPos = new Float64Array(jointNames.length * 3);
  for (let j = 0; j < jointNames.length; j += 1) {
    const m = invert(Float64Array.from(ibm.subarray(j * 16, j * 16 + 16)));
    jointPos[j * 3] = m[12]!;
    jointPos[j * 3 + 1] = m[13]!;
    jointPos[j * 3 + 2] = m[14]!;
  }
  const nv = pos.length / 3;
  const dominant = new Uint8Array(nv);
  for (let v = 0; v < nv; v += 1) {
    let best = 0;
    for (let s = 1; s < 4; s += 1) if (weights[v * 4 + s]! > weights[v * 4 + best]!) best = s;
    dominant[v] = joints[v * 4 + best]!;
  }

  const geom = new BufferGeometry();
  geom.setAttribute('position', new BufferAttribute(pos, 3));
  geom.setIndex(new BufferAttribute(idx, 1));
  // indirect: the BVH must not reorder the index (the hidden-triangle mask and the face indexes refer to the file's order)
  const bvh = new MeshBVH(geom, { indirect: true });

  // surface samples (area weighted), for outlines and slices
  const nt = idx.length / 3;
  const area = new Float64Array(nt);
  let total = 0;
  for (let t = 0; t < nt; t += 1) {
    const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, c = idx[t * 3 + 2]! * 3;
    const ux = pos[b]! - pos[a]!, uy = pos[b + 1]! - pos[a + 1]!, uz = pos[b + 2]! - pos[a + 2]!;
    const vx = pos[c]! - pos[a]!, vy = pos[c + 1]! - pos[a + 1]!, vz = pos[c + 2]! - pos[a + 2]!;
    area[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    total += area[t]!;
  }
  const want = 120000;
  const random = rng(1);
  const sp: number[] = [];
  const sn: number[] = [];
  for (let t = 0; t < nt; t += 1) {
    const exact = (area[t]! / total) * want;
    let n = Math.floor(exact);
    if (random() < exact - n) n += 1;
    const ia = idx[t * 3]!, ib = idx[t * 3 + 1]!, ic = idx[t * 3 + 2]!;
    for (let i = 0; i < n; i += 1) {
      let u = random(), w = random();
      if (u + w > 1) {
        u = 1 - u;
        w = 1 - w;
      }
      const s = 1 - u - w;
      for (let k = 0; k < 3; k += 1) {
        sp.push(pos[ia * 3 + k]! * s + pos[ib * 3 + k]! * u + pos[ic * 3 + k]! * w);
        sn.push(nor[ia * 3 + k]! * s + nor[ib * 3 + k]! * u + nor[ic * 3 + k]! * w);
      }
    }
  }
  const samples = Float32Array.from(sp);
  const sampleNormals = Float32Array.from(sn);
  for (let i = 0; i < sampleNormals.length; i += 3) {
    const l = Math.hypot(sampleNormals[i]!, sampleNormals[i + 1]!, sampleNormals[i + 2]!) || 1;
    sampleNormals[i] = sampleNormals[i]! / l;
    sampleNormals[i + 1] = sampleNormals[i + 1]! / l;
    sampleNormals[i + 2] = sampleNormals[i + 2]! / l;
  }

  // vertex grid for nearest-vertex queries
  const CELL = 0.03;
  const grid = new Map<number, number[]>();
  const cellKey = (i: number, j: number, k: number) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  for (let v = 0; v < nv; v += 1) {
    const key = cellKey(Math.floor(pos[v * 3]! / CELL), Math.floor(pos[v * 3 + 1]! / CELL), Math.floor(pos[v * 3 + 2]! / CELL));
    let c = grid.get(key);
    if (!c) grid.set(key, (c = []));
    c.push(v);
  }

  const joint = (name: string): [number, number, number] => {
    const j = jointIndex.get(name);
    if (j === undefined) throw new Error(`the body has no joint ${name}`);
    return [jointPos[j * 3]!, jointPos[j * 3 + 1]!, jointPos[j * 3 + 2]!];
  };

  const q = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const body: Body = {
    sex, glb, pos, nor, idx, joints, weights, jointNames, jointIndex, jointPos, dominant, samples, sampleNormals,
    lm: undefined as unknown as Landmarks,
    joint,
    closest(x, y, z, out, maxDist = Infinity) {
      q.set(x, y, z);
      const r = bvh.closestPointToPoint(q, hit, 0, maxDist);
      if (!r) return null;
      const t = r.faceIndex;
      const ia = idx[t * 3]!, ib = idx[t * 3 + 1]!, ic = idx[t * 3 + 2]!;
      const px = r.point.x, py = r.point.y, pz = r.point.z;
      // barycentric of the point in the triangle -> smooth normal
      const ax = pos[ia * 3]!, ay = pos[ia * 3 + 1]!, az = pos[ia * 3 + 2]!;
      const v0x = pos[ib * 3]! - ax, v0y = pos[ib * 3 + 1]! - ay, v0z = pos[ib * 3 + 2]! - az;
      const v1x = pos[ic * 3]! - ax, v1y = pos[ic * 3 + 1]! - ay, v1z = pos[ic * 3 + 2]! - az;
      const v2x = px - ax, v2y = py - ay, v2z = pz - az;
      const d00 = v0x * v0x + v0y * v0y + v0z * v0z, d01 = v0x * v1x + v0y * v1y + v0z * v1z, d11 = v1x * v1x + v1y * v1y + v1z * v1z;
      const d20 = v2x * v0x + v2y * v0y + v2z * v0z, d21 = v2x * v1x + v2y * v1y + v2z * v1z;
      const den = d00 * d11 - d01 * d01 || 1;
      const bv = (d11 * d20 - d01 * d21) / den, bw = (d00 * d21 - d01 * d20) / den, bu = 1 - bv - bw;
      let nx = nor[ia * 3]! * bu + nor[ib * 3]! * bv + nor[ic * 3]! * bw;
      let ny = nor[ia * 3 + 1]! * bu + nor[ib * 3 + 1]! * bv + nor[ic * 3 + 1]! * bw;
      let nz = nor[ia * 3 + 2]! * bu + nor[ib * 3 + 2]! * bv + nor[ic * 3 + 2]! * bw;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      out.x = px;
      out.y = py;
      out.z = pz;
      out.nx = nx;
      out.ny = ny;
      out.nz = nz;
      out.dist = r.distance;
      out.gap = (x - px) * nx + (y - py) * ny + (z - pz) * nz;
      out.face = t;
      return out;
    },
    nearest(x, y, z, k) {
      const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL);
      const bestV = new Int32Array(k).fill(-1);
      const bestD = new Float64Array(k).fill(Infinity);
      for (let ring = 0; ring < 60; ring += 1) {
        for (let i = ci - ring; i <= ci + ring; i += 1) for (let j = cj - ring; j <= cj + ring; j += 1) {
          const edge = Math.abs(i - ci) === ring || Math.abs(j - cj) === ring;
          for (let kk = ck - ring; kk <= ck + ring; kk += edge ? 1 : 2 * ring || 1) {
            const c = grid.get(cellKey(i, j, kk));
            if (!c) continue;
            for (let n = 0; n < c.length; n += 1) {
              const v = c[n]!;
              const d = (pos[v * 3]! - x) ** 2 + (pos[v * 3 + 1]! - y) ** 2 + (pos[v * 3 + 2]! - z) ** 2;
              if (d >= bestD[k - 1]!) continue;
              let s = k - 1;
              while (s > 0 && bestD[s - 1]! > d) {
                bestD[s] = bestD[s - 1]!;
                bestV[s] = bestV[s - 1]!;
                s -= 1;
              }
              bestD[s] = d;
              bestV[s] = v;
            }
          }
        }
        // every vertex nearer than the k-th found lies in the rings searched once the ring reaches past its distance
        if (bestV[k - 1]! >= 0 && Math.sqrt(bestD[k - 1]!) <= ring * CELL) break;
      }
      return Array.from(bestV).filter((v) => v >= 0);
    },
  };
  body.lm = measure(body);
  return body;
}

/** Points of the surface samples matching a test (indexes). */
function select(b: Body, test: (x: number, y: number, z: number) => boolean): number[] {
  const out: number[] = [];
  const s = b.samples;
  for (let i = 0; i < s.length; i += 3) if (test(s[i]!, s[i + 1]!, s[i + 2]!)) out.push(i / 3);
  return out;
}

function measure(b: Body): Landmarks {
  const s = b.samples;
  const hips = b.joint('Hips');
  const neck = b.joint('Neck');
  const head = b.joint('Head');
  const lArm = b.joint('LeftArm');
  const lHand = b.joint('LeftHand');
  const lUpLeg = b.joint('LeftUpLeg');
  const lFoot = b.joint('LeftFoot');
  const lLeg = b.joint('LeftLeg');

  // ---- front outline of the left half above the hips: lowest and highest point per 1 cm column of |x|
  const COL = 0.01;
  const cols = Math.ceil(1 / COL);
  const low = new Float64Array(cols).fill(Infinity);
  const high = new Float64Array(cols).fill(-Infinity);
  for (let i = 0; i < s.length; i += 3) {
    const y = s[i + 1]!;
    if (y < hips[1] || s[i]! < 0) continue;
    const c = Math.floor(s[i]! / COL);
    if (c >= cols) continue;
    if (y < low[c]!) low[c] = y;
    if (y > high[c]!) high[c] = y;
  }
  // the armpit: the corner between the side of the chest (its lowest point rises outwards as the chest widens) and the arm's
  // underside (falling gently towards the hand): the highest lowest-point between the middle of the chest and past the shoulder
  let ac = 5;
  for (let c = 5; c <= Math.min(cols - 3, Math.round((lArm[0] + 0.12) / COL)); c += 1) if (Number.isFinite(low[c]!) && low[c]! > low[ac]!) ac = c;
  const armpitX = ac * COL;
  const armpitY = low[ac]!;
  const shoulderTopY = high[ac]!;

  const armDir = [lHand[0] - lArm[0], lHand[1] - lArm[1], lHand[2] - lArm[2]];
  const armLen = Math.hypot(armDir[0]!, armDir[1]!, armDir[2]!);
  const arm: Axis = { origin: lArm, dir: [armDir[0]! / armLen, armDir[1]! / armLen, armDir[2]! / armLen], length: armLen };
  // arm radius: mean distance of the samples round the upper arm's middle from the axis
  const radiusAround = (ax: Axis, t: number, band: number, test: (x: number, y: number, z: number) => boolean) => {
    const cx = ax.origin[0] + ax.dir[0] * t, cy = ax.origin[1] + ax.dir[1] * t, cz = ax.origin[2] + ax.dir[2] * t;
    let sum = 0, n = 0;
    for (let i = 0; i < s.length; i += 3) {
      const x = s[i]!, y = s[i + 1]!, z = s[i + 2]!;
      if (!test(x, y, z)) continue;
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const along = dx * ax.dir[0] + dy * ax.dir[1] + dz * ax.dir[2];
      if (Math.abs(along) > band) continue;
      const r = Math.hypot(dx - along * ax.dir[0], dy - along * ax.dir[1], dz - along * ax.dir[2]);
      if (r > 0.2) continue;
      sum += r;
      n += 1;
    }
    return n ? sum / n : 0.04;
  };
  const armRadius = radiusAround(arm, armLen * 0.35, 0.01, (x) => x > 0);

  // ---- torso slices
  const slice = (y: number, xlim: number) => {
    const ids = select(b, (x, yy) => Math.abs(yy - y) < 0.006 && Math.abs(x) < xlim);
    const xs = ids.map((i) => s[i * 3]!);
    const zs = ids.map((i) => s[i * 3 + 2]!);
    const xMax = percentile(xs.map(Math.abs), 0.99);
    const zMin = percentile(zs, 0.01), zMax = percentile(zs, 0.99);
    return { halfWidth: xMax, halfDepth: (zMax - zMin) / 2, z: (zMax + zMin) / 2 };
  };
  const chestY = armpitY - 0.04;
  const chest = slice(chestY, armpitX - 0.005);
  const waistY = (b.joint('Spine')[1] + b.joint('Spine1')[1]) / 2;

  // ---- head
  const headIds = select(b, (x, y) => y > neck[1] + 0.04 && Math.abs(x) < 0.15);
  let headTopY = -Infinity;
  for (const i of headIds) headTopY = Math.max(headTopY, s[i * 3 + 1]!);
  const eyeY = EYE_Y[b.sex];
  const headBand = select(b, (x, y) => Math.abs(y - (eyeY + 0.02)) < 0.01 && Math.abs(x) < 0.15);
  const hx = headBand.map((i) => Math.abs(s[i * 3]!));
  const hz = headBand.map((i) => s[i * 3 + 2]!);
  const headHalfWidth = percentile(hx, 0.995);
  const hzMin = percentile(hz, 0.005), hzMax = percentile(hz, 0.995);

  // ---- hips, crotch and legs
  let crotchY = 0;
  {
    // the highest point between the legs: lowest sample of the middle column above the knees
    let lowMid = Infinity;
    for (let i = 0; i < s.length; i += 3) if (Math.abs(s[i]!) < 0.01 && s[i + 1]! > lLeg[1] + 0.1 && s[i + 1]! < hips[1]) lowMid = Math.min(lowMid, s[i + 1]!);
    crotchY = Number.isFinite(lowMid) ? lowMid : lUpLeg[1] - 0.08;
  }
  const hipY = crotchY + 0.35 * (hips[1] + 0.08 - crotchY);
  const hip = slice(hipY, 0.4);
  const legDir = [lFoot[0] - lUpLeg[0], lFoot[1] - lUpLeg[1], lFoot[2] - lUpLeg[2]];
  const legLen = Math.hypot(legDir[0]!, legDir[1]!, legDir[2]!);
  const leg: Axis = { origin: lUpLeg, dir: [legDir[0]! / legLen, legDir[1]! / legLen, legDir[2]! / legLen], length: legLen };
  const thighRadius = radiusAround(leg, legLen * 0.25, 0.01, (x) => x > 0.02);

  // ---- feet: samples weighted mostly to a foot or toe joint
  const footOf = (side: 1 | -1): FootBox => {
    const names = side > 0 ? ['LeftFoot', 'LeftToeBase'] : ['RightFoot', 'RightToeBase'];
    const ids = new Set(names.map((n) => b.jointIndex.get(n)!));
    const vs: number[] = [];
    for (let v = 0; v < b.pos.length / 3; v += 1) if (ids.has(b.dominant[v]!) && b.pos[v * 3 + 1]! < 0.16) vs.push(v);
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const v of vs) for (let k = 0; k < 3; k += 1) {
      min[k] = Math.min(min[k]!, b.pos[v * 3 + k]!);
      max[k] = Math.max(max[k]!, b.pos[v * 3 + k]!);
    }
    // heel-to-toe in the floor plane, from the principal axis of the foot's floor footprint
    const flat = new Float64Array(vs.length * 3);
    vs.forEach((v, i) => {
      flat[i * 3] = b.pos[v * 3]!;
      flat[i * 3 + 2] = b.pos[v * 3 + 2]!;
    });
    const p = pca(flat);
    let d = p.axes[2]!;
    if (d[2] < 0) d = [-d[0], -d[1], -d[2]];
    const l = Math.hypot(d[0], d[2]) || 1;
    const dir: [number, number, number] = [d[0] / l, 0, d[2] / l];
    const centre: [number, number, number] = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    let heel = Infinity, toe = -Infinity, halfWidth = 0;
    for (const v of vs) {
      const dx = b.pos[v * 3]! - centre[0], dz = b.pos[v * 3 + 2]! - centre[2];
      const t = dx * dir[0] + dz * dir[2];
      heel = Math.min(heel, t);
      toe = Math.max(toe, t);
      halfWidth = Math.max(halfWidth, Math.abs(-dx * dir[2] + dz * dir[0]));
    }
    return { min, max, dir, centre, heel, toe, halfWidth };
  };

  return {
    armpitX, armpitY, shoulderTopY, arm, armRadius,
    chestY, chestHalfWidth: chest.halfWidth, chestHalfDepth: chest.halfDepth, chestZ: chest.z, waistY,
    neckY: neck[1], headTopY, eyeY, headZ: (hzMin + hzMax) / 2, headHalfWidth, headHalfDepth: (hzMax - hzMin) / 2,
    hipsY: hips[1], crotchY, hipY, hipHalfWidth: hip.halfWidth, hipZ: hip.z, leg, thighRadius, kneeY: lLeg[1], ankleY: lFoot[1] * 0.6,
    feet: [footOf(1), footOf(-1)],
  };
  void head;
}
