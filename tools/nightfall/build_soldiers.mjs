#!/usr/bin/env node
/**
 * NIGHTFALL soldiers: turns the rigged Meshy files (sources and task ids: assets/nightfall/THIRD_PARTY.md) into small GLBs for phones.
 *
 *   node tools/nightfall/build_soldiers.mjs <source folder> assets/nightfall/models/soldiers
 *
 * <source folder> holds: <id>_rig.glb (the 16 000-triangle rigged character), <id>_high.glb (the model as downloaded, for the
 * first-person arms), and the clips made on the sentinel's skeleton (walking.glb, running.glb, anim_<action>.glb).
 *
 * Output, no pictures inside (Hermes never decodes an image in a GLB; `build_soldier_textures.py` writes the JPEGs):
 *   <id>.glb        one vertex buffer, two index lists (nodes `lod0`, `lod1`), the skeleton with the `mixamorig:` prefix removed
 *   arms_<side>.glb the forearms and gloved hands of one soldier per side for the first-person view, cut from the high model
 *   clips.glb       the movements, rotation only plus the hips' offset, without fingers and without travel (clips.json: speeds)
 *   arms_<side>.json (in the source folder) where each picture patch moved to, read by the picture script
 */
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

const [, , SRC, DST] = process.argv;
if (!SRC || !DST) {
  console.error('usage: node tools/nightfall/build_soldiers.mjs <source folder> <output folder>');
  process.exit(1);
}
await MeshoptSimplifier.ready;
fs.mkdirSync(DST, { recursive: true });

const SOLDIERS = ['sentinel', 'visor', 'balaclava', 'shemagh'];
const ARMS = { defenders: 'visor', attackers: 'shemagh' };
const LOD1_TRIANGLES = 4200;
const ARM_TRIANGLES = 7000;
/** name: [file, first second, last second, loop, frames per second] (null = to the end) */
const CLIPS = {
  Walk: ['walking', 0, null, true],
  Run: ['running', 0, null, true],
  RunAim: ['anim_98', 0, null, true],
  WalkBack: ['anim_233', 0, null, true],
  WalkAim: ['anim_234', 0, null, true],
  Stand: ['anim_170', 0, 0.34, false],
  Reload: ['anim_170', 0, null, false],
  DeathBack: ['anim_183', 0.35, null, false],
  DeathFront: ['anim_184', 0, null, false],
  Sprint: ['anim_511', 0, null, true],
  Crouch: ['anim_258', 0, null, true],
  CrouchWalk: ['anim_524', 0, null, true],
};
const FPS = 24;
const bare = (n) => n.replace(/^mixamorig:/, '');

// ---------------------------------------------------------------- glTF in
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function readGlb(file) {
  const d = fs.readFileSync(file);
  const n = d.readUInt32LE(12);
  const json = JSON.parse(d.subarray(20, 20 + n).toString('utf8'));
  const bin = d.subarray(28 + n);
  const acc = (i) => {
    const a = json.accessors[i];
    const v = json.bufferViews[a.bufferView];
    const T = COMP[a.componentType];
    const len = a.count * SIZE[a.type];
    const at = bin.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (v.byteStride && v.byteStride !== SIZE[a.type] * T.BYTES_PER_ELEMENT) throw new Error('interleaved buffers are not supported');
    return new T(d.buffer.slice(at, at + len * T.BYTES_PER_ELEMENT));
  };
  return { json, acc };
}

// ---------------------------------------------------------------- glTF out
class Glb {
  constructor() {
    this.chunks = [];
    this.at = 0;
    this.json = { asset: { version: '2.0', generator: 'tools/nightfall/build_soldiers.mjs' }, bufferViews: [], accessors: [] };
  }
  add(arr, type, componentType, extra = {}, target) {
    const bytes = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    this.chunks.push(bytes, Buffer.alloc(pad));
    // Three-byte vertices would be misaligned: every vertex attribute here is a multiple of four bytes.
    this.json.bufferViews.push({ buffer: 0, byteOffset: this.at, byteLength: bytes.length, ...(target ? { target } : {}) });
    this.at += bytes.length + pad;
    this.json.accessors.push({ bufferView: this.json.bufferViews.length - 1, componentType, count: arr.length / SIZE[type], type, ...extra });
    return this.json.accessors.length - 1;
  }
  write(file) {
    this.json.buffers = [{ byteLength: this.at }];
    let j = Buffer.from(JSON.stringify(this.json));
    j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
    const head = Buffer.alloc(20);
    head.write('glTF', 0);
    head.writeUInt32LE(2, 4);
    head.writeUInt32LE(28 + j.length + this.at, 8);
    head.writeUInt32LE(j.length, 12);
    head.writeUInt32LE(0x4e4f534a, 16);
    const bh = Buffer.alloc(8);
    bh.writeUInt32LE(this.at, 0);
    bh.writeUInt32LE(0x004e4942, 4);
    fs.writeFileSync(file, Buffer.concat([head, j, bh, ...this.chunks]));
    return fs.statSync(file).size;
  }
}

// ---------------------------------------------------------------- small maths
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
};
const qlerp = (a, b, t) => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
  const q = [0, 1, 2, 3].map((k) => a[k] * (1 - t) + b[k] * s * t);
  const l = Math.hypot(...q);
  return q.map((x) => x / l);
};

/** World rest pose of every node (rotation + position; the rigs are in metres with unit scale). */
function restPose(json) {
  const parent = new Map();
  json.nodes.forEach((n, i) => n.children?.forEach((c) => parent.set(c, i)));
  const out = new Map();
  const get = (i) => {
    if (out.has(i)) return out.get(i);
    const n = json.nodes[i];
    const q = n.rotation ?? [0, 0, 0, 1];
    const t = n.translation ?? [0, 0, 0];
    const p = parent.has(i) ? get(parent.get(i)) : null;
    const r = p ? { q: qmul(p.q, q), t: qrot(p.q, t).map((x, k) => x + p.t[k]) } : { q, t };
    out.set(i, r);
    return r;
  };
  json.nodes.forEach((_, i) => get(i));
  return { world: out, parent };
}

function octByte(n) {
  const out = new Int8Array((n.length / 3) * 4);
  for (let i = 0; i < n.length / 3; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, n[i * 3 + k])) * 127);
  return out;
}
const u16 = (a) => Uint16Array.from(a, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535));
function weightBytes(w) {
  const out = new Uint8Array(w.length);
  for (let i = 0; i < w.length; i += 4) {
    const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3] || 1;
    let left = 255;
    let big = 0;
    for (let k = 0; k < 4; k++) {
      out[i + k] = Math.round((w[i + k] / s) * 255);
      left -= out[i + k];
      if (w[i + k] > w[i + big]) big = k;
    }
    out[i + big] += left;
  }
  return out;
}
function box(p) {
  const min = [1e9, 1e9, 1e9];
  const max = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.length; i++) {
    min[i % 3] = Math.min(min[i % 3], p[i]);
    max[i % 3] = Math.max(max[i % 3], p[i]);
  }
  return { min, max };
}

/** Writes a skinned mesh: `joints` = [{name, parent (index or -1), t, q}], one vertex buffer, one node per index list. */
function writeSkinned(file, name, joints, inverse, v, lods) {
  const g = new Glb();
  const b = box(v.position);
  const attributes = {
    POSITION: g.add(v.position, 'VEC3', 5126, { min: b.min, max: b.max }, 34962),
    NORMAL: 0,
    TEXCOORD_0: g.add(u16(v.uv), 'VEC2', 5123, { normalized: true }, 34962),
    JOINTS_0: g.add(Uint8Array.from(v.joints), 'VEC4', 5121, {}, 34962),
    WEIGHTS_0: g.add(weightBytes(v.weights), 'VEC4', 5121, { normalized: true }, 34962),
  };
  // Normals as bytes with a stride of four (KHR_mesh_quantization, which three.js reads natively).
  const nb = octByte(v.normal);
  const na = g.add(nb, 'VEC4', 5120, { normalized: true }, 34962);
  g.json.bufferViews[g.json.accessors[na].bufferView].byteStride = 4;
  Object.assign(g.json.accessors[na], { type: 'VEC3', count: nb.length / 4 });
  attributes.NORMAL = na;
  g.json.extensionsUsed = ['KHR_mesh_quantization'];
  g.json.extensionsRequired = ['KHR_mesh_quantization'];
  const nodes = joints.map((j) => ({ name: j.name, translation: j.t, rotation: j.q }));
  joints.forEach((j, i) => {
    if (j.parent >= 0) (nodes[j.parent].children ??= []).push(i);
  });
  const roots = joints.map((j, i) => (j.parent < 0 ? i : -1)).filter((i) => i >= 0);
  g.json.meshes = [];
  for (const [k, index] of lods.entries()) {
    const ia = g.add(v.position.length / 3 > 65535 ? index : Uint16Array.from(index), 'SCALAR', v.position.length / 3 > 65535 ? 5125 : 5123, {}, 34963);
    g.json.meshes.push({ name: `lod${k}`, primitives: [{ attributes, indices: ia, material: 0 }] });
    nodes.push({ name: `lod${k}`, mesh: k, skin: 0 });
    roots.push(nodes.length - 1);
  }
  nodes.push({ name, children: roots });
  g.json.nodes = nodes;
  g.json.skins = [{ joints: joints.map((_, i) => i), inverseBindMatrices: g.add(inverse, 'MAT4', 5126) }];
  g.json.materials = [{ name, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } }];
  g.json.scenes = [{ nodes: [nodes.length - 1] }];
  g.json.scene = 0;
  return g.write(file);
}

function jointsOf(json) {
  const list = json.skins[0].joints;
  const { parent, world } = restPose(json);
  return { list, world, joints: list.map((n) => ({ name: bare(json.nodes[n].name), parent: parent.has(n) ? list.indexOf(parent.get(n)) : -1, t: json.nodes[n].translation ?? [0, 0, 0], q: json.nodes[n].rotation ?? [0, 0, 0, 1] })) };
}

// ---------------------------------------------------------------- soldiers
const rigs = {};
for (const id of SOLDIERS) {
  const src = readGlb(path.join(SRC, `${id}_rig.glb`));
  const prim = src.json.meshes[0].primitives[0];
  const v = { position: src.acc(prim.attributes.POSITION), normal: src.acc(prim.attributes.NORMAL), uv: src.acc(prim.attributes.TEXCOORD_0), joints: src.acc(prim.attributes.JOINTS_0), weights: src.acc(prim.attributes.WEIGHTS_0) };
  const index = Uint32Array.from(src.acc(prim.indices));
  const { joints, world, list } = jointsOf(src.json);
  const inverse = src.acc(src.json.skins[0].inverseBindMatrices);
  const [far, err] = MeshoptSimplifier.simplifyWithAttributes(index, v.position, 3, v.normal, 3, [0.3, 0.3, 0.3], null, LOD1_TRIANGLES * 3, 0.018, ['Prune']);
  rigs[id] = { v, index, joints, world, list, inverse };
  const size = writeSkinned(path.join(DST, `${id}.glb`), id, joints, inverse, v, [index, far]);
  console.log(id, 'triangles', index.length / 3, far.length / 3, 'error', err.toFixed(4), 'joints', joints.length, `${(size / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------- first-person arms
const isArm = (name) => /^(Left|Right)(Arm|ForeArm|Hand)/.test(name);
for (const [side, id] of Object.entries(ARMS)) {
  const rig = rigs[id];
  const src = readGlb(path.join(SRC, `${id}_high.glb`));
  const prim = src.json.meshes[0].primitives[0];
  const pos = src.acc(prim.attributes.POSITION);
  const nor = src.acc(prim.attributes.NORMAL);
  const uv = src.acc(prim.attributes.TEXCOORD_0);
  const index = src.acc(prim.indices);
  // The rig is the same model scaled to its height and stood on the floor.
  const a = box(pos);
  const b = box(rig.v.position);
  const scale = (b.max[1] - b.min[1]) / (a.max[1] - a.min[1]);
  const off = [0, 1, 2].map((k) => (b.min[k] + b.max[k]) / 2 - ((a.min[k] + a.max[k]) / 2) * scale);
  for (let i = 0; i < pos.length; i++) pos[i] = pos[i] * scale + off[i % 3];
  // Skin weights from the nearest rigged vertices (1 cm cells).
  const cell = 0.012;
  const grid = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  const rp = rig.v.position;
  const armVert = new Uint8Array(rp.length / 3);
  for (let i = 0; i < rp.length / 3; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) if (isArm(rig.joints[rig.v.joints[i * 4 + k]].name)) w += rig.v.weights[i * 4 + k];
    armVert[i] = w > 0.55 ? 1 : 0;
    const kk = key(rp[i * 3], rp[i * 3 + 1], rp[i * 3 + 2]);
    if (!grid.has(kk)) grid.set(kk, []);
    grid.get(kk).push(i);
  }
  const nearest = (x, y, z) => {
    let best = [];
    for (let r = 1; r <= 3 && best.length < 3; r++) {
      best = [];
      for (let dx = -r; dx <= r; dx++)
        for (let dy = -r; dy <= r; dy++)
          for (let dz = -r; dz <= r; dz++)
            for (const i of grid.get(key(x + dx * cell, y + dy * cell, z + dz * cell)) ?? []) best.push([(rp[i * 3] - x) ** 2 + (rp[i * 3 + 1] - y) ** 2 + (rp[i * 3 + 2] - z) ** 2, i]);
    }
    return best.sort((p, q) => p[0] - q[0]).slice(0, 3);
  };
  const minX = 0.16;
  const near = new Map();
  const at = (i) => {
    let n = near.get(i);
    if (!n) {
      n = Math.abs(pos[i * 3]) > minX ? nearest(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]) : [];
      near.set(i, n);
    }
    return n;
  };
  const kept = [];
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    if (tri.every((i) => at(i).length && armVert[at(i)[0][1]])) kept.push(...tri);
  }
  const remap = new Map();
  const back = [];
  let idx = Uint32Array.from(kept, (i) => {
    if (!remap.has(i)) {
      remap.set(i, back.length);
      back.push(i);
    }
    return remap.get(i);
  });
  const pick = (arr, n, from) => Float32Array.from({ length: from.length * n }, (_, k) => arr[from[Math.floor(k / n)] * n + (k % n)]);
  let P = pick(pos, 3, back);
  let N = pick(nor, 3, back);
  let U = pick(uv, 2, back);
  const [low, err] = MeshoptSimplifier.simplifyWithAttributes(idx, P, 3, N, 3, [0.4, 0.4, 0.4], null, ARM_TRIANGLES * 3, 0.02, []);
  // Compact to the vertices that are left.
  const used = new Map();
  const list = [];
  idx = Uint32Array.from(low, (i) => {
    if (!used.has(i)) {
      used.set(i, list.length);
      list.push(i);
    }
    return used.get(i);
  });
  P = pick(P, 3, list);
  N = pick(N, 3, list);
  U = pick(U, 2, list);
  const n = list.length;
  // Joints: only the arms; the upper arms become roots at their rest place.
  const keep = rig.joints.map((j, i) => (isArm(j.name) ? i : -1)).filter((i) => i >= 0);
  const joints = keep.map((i) => {
    const j = rig.joints[i];
    const p = keep.indexOf(j.parent);
    const w = rig.world.get(rig.list[i]);
    return { name: j.name, parent: p, t: p < 0 ? w.t : j.t, q: p < 0 ? w.q : j.q };
  });
  const inverse = Float32Array.from(keep.flatMap((i) => [...rig.inverse.subarray(i * 16, i * 16 + 16)]));
  const J = new Uint8Array(n * 4);
  const W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const sum = new Map();
    const nb = nearest(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (const [d, r] of nb) {
      const f = 1 / (d + 1e-6);
      for (let k = 0; k < 4; k++) {
        const j = keep.indexOf(rig.v.joints[r * 4 + k]);
        const w = rig.v.weights[r * 4 + k] * f;
        if (j >= 0 && w > 0) sum.set(j, (sum.get(j) ?? 0) + w);
      }
    }
    const top = [...sum].sort((p, q) => q[1] - p[1]).slice(0, 4);
    const tot = top.reduce((s, x) => s + x[1], 0) || 1;
    top.forEach(([j, w], k) => {
      J[i * 4 + k] = j;
      W[i * 4 + k] = w / tot;
    });
  }
  // Pack the arms' picture patches into their own picture: patches = triangles joined by shared vertices.
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let t = 0; t < idx.length; t += 3) {
    up[find(idx[t])] = find(idx[t + 1]);
    up[find(idx[t + 1])] = find(idx[t + 2]);
  }
  const patches = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const p = patches.get(r) ?? { x0: 1, y0: 1, x1: 0, y1: 0, v: [] };
    p.x0 = Math.min(p.x0, U[i * 2]);
    p.x1 = Math.max(p.x1, U[i * 2]);
    p.y0 = Math.min(p.y0, U[i * 2 + 1]);
    p.y1 = Math.max(p.y1, U[i * 2 + 1]);
    p.v.push(i);
    patches.set(r, p);
  }
  const all = [...patches.values()].map((p) => ({ ...p, w: p.x1 - p.x0, h: p.y1 - p.y0 })).sort((p, q) => q.h - p.h);
  const PAD = 0.004;
  const tryPack = (k) => {
    let x = PAD;
    let y = PAD;
    let row = 0;
    for (const p of all) {
      const w = p.w * k + PAD * 2;
      const h = p.h * k + PAD * 2;
      if (x + w > 1) {
        x = PAD;
        y += row;
        row = 0;
      }
      if (x + w > 1 || y + h > 1) return false;
      p.X = x + PAD;
      p.Y = y + PAD;
      x += w;
      row = Math.max(row, h);
    }
    return true;
  };
  let lo = 0.2;
  let hi = 12;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (tryPack(m)) lo = m;
    else hi = m;
  }
  tryPack(lo);
  for (const p of all) for (const i of p.v) {
    U[i * 2] = p.X + (U[i * 2] - p.x0) * lo;
    U[i * 2 + 1] = p.Y + (U[i * 2 + 1] - p.y0) * lo;
  }
  fs.writeFileSync(path.join(SRC, `arms_${side}.json`), JSON.stringify({ source: id, scale: lo, pad: PAD, patches: all.map((p) => [p.x0, p.y0, p.w, p.h, p.X, p.Y]) }));
  const size = writeSkinned(path.join(DST, `arms_${side}.glb`), `arms_${side}`, joints, inverse, { position: P, normal: N, uv: U, joints: J, weights: W }, [idx]);
  console.log('arms', side, 'from', kept.length / 3, 'to', idx.length / 3, 'error', err.toFixed(4), 'patches', all.length, 'picture scale', lo.toFixed(2), `${(size / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------- clips
{
  const g = new Glb();
  const bones = rigs.sentinel.joints.filter((j) => !/Hand(Index|Middle|Ring|Pinky|Thumb)/.test(j.name)).map((j) => j.name);
  g.json.nodes = bones.map((name) => ({ name }));
  g.json.animations = [];
  const info = {};
  for (const [name, [file, from, to, loop]] of Object.entries(CLIPS)) {
    const src = readGlb(path.join(SRC, `${file}.glb`));
    const an = src.json.animations[0];
    const track = (bone, prop) => {
      const c = an.channels.find((x) => bare(src.json.nodes[x.target.node].name) === bone && x.target.path === prop);
      const s = an.samplers[c.sampler];
      return { t: src.acc(s.input), v: src.acc(s.output), n: prop === 'rotation' ? 4 : 3 };
    };
    const sample = (tr, t) => {
      let i = 0;
      while (i < tr.t.length - 2 && tr.t[i + 1] < t) i++;
      const k = tr.t.length < 2 ? 0 : Math.min(1, Math.max(0, (t - tr.t[i]) / (tr.t[i + 1] - tr.t[i])));
      const A = [...tr.v.subarray(i * tr.n, i * tr.n + tr.n)];
      const B = tr.t.length < 2 ? A : [...tr.v.subarray((i + 1) * tr.n, (i + 1) * tr.n + tr.n)];
      return tr.n === 4 ? qlerp(A, B, k) : A.map((x, j) => x + (B[j] - x) * k);
    };
    const hips = track('Hips', 'translation');
    const end = to ?? hips.t[hips.t.length - 1];
    const dur = end - from;
    const frames = Math.max(2, Math.round(dur * FPS) + 1);
    const times = Float32Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * dur);
    const input = g.add(times, 'SCALAR', 5126, { min: [0], max: [dur] });
    const channels = [];
    const samplers = [];
    for (const [node, bone] of bones.entries()) {
      const tr = track(bone, 'rotation');
      const out = new Int16Array(frames * 4);
      let prev = null;
      for (let i = 0; i < frames; i++) {
        let q = sample(tr, from + times[i]);
        if (prev && q[0] * prev[0] + q[1] * prev[1] + q[2] * prev[2] + q[3] * prev[3] < 0) q = q.map((x) => -x);
        prev = q;
        out.set(q.map((x) => Math.round(x * 32767)), i * 4);
      }
      samplers.push({ input, output: g.add(out, 'VEC4', 5122, { normalized: true }), interpolation: 'LINEAR' });
      channels.push({ sampler: samplers.length - 1, target: { node, path: 'rotation' } });
    }
    // Hips: as an offset relative to the rest height; a loop loses its travel (the game moves the player), a fall keeps it.
    const rest = rigs.sentinel.joints.find((j) => j.name === 'Hips').t;
    const A = sample(hips, from);
    const B = sample(hips, end);
    const out = new Float32Array(frames * 3);
    for (let i = 0; i < frames; i++) {
      const p = sample(hips, from + times[i]);
      const k = i / (frames - 1);
      const start = loop ? [A[0] + (B[0] - A[0]) * k, 0, A[2] + (B[2] - A[2]) * k] : [A[0], 0, A[2]];
      out.set([p[0] - start[0], p[1], p[2] - start[2]], i * 3);
    }
    samplers.push({ input, output: g.add(out, 'VEC3', 5126), interpolation: 'LINEAR' });
    channels.push({ sampler: samplers.length - 1, target: { node: bones.indexOf('Hips'), path: 'translation' } });
    g.json.animations.push({ name, channels, samplers });
    // Ground speed the feet were animated for: how fast a planted foot moves back under the body.
    let speed = 0;
    if (loop) {
      const travel = Math.hypot(B[0] - A[0], B[2] - A[2]) / dur;
      const chain = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot'];
      const chainR = ['Hips', 'RightUpLeg', 'RightLeg', 'RightFoot'];
      const foot = (names, t) => {
        let q = [0, 0, 0, 1];
        let p = [0, 0, 0];
        for (const b of names) {
          const j = rigs.sentinel.joints.find((x) => x.name === b);
          const o = b === 'Hips' ? sample(hips, t).map((x, k) => x - (k === 1 ? 0 : A[k] + ((B[k] - A[k]) * (t - from)) / dur)) : j.t;
          p = p.map((x, k) => x + qrot(q, o)[k]);
          q = qmul(q, sample(track(b, 'rotation'), t));
        }
        return p;
      };
      let best = 0;
      let cnt = 0;
      for (let i = 0; i < 40; i++) {
        const t = from + (dur * i) / 40;
        const dt = dur / 40;
        const l = foot(chain, t);
        const r = foot(chainR, t);
        const c = l[1] < r[1] ? chain : chainR;
        const p0 = foot(c, t);
        const p1 = foot(c, Math.min(end, t + dt));
        best += Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) / dt;
        cnt++;
      }
      speed = Math.max(travel, best / cnt);
    }
    info[name] = { seconds: +dur.toFixed(3), ...(loop ? { speed: +speed.toFixed(2) } : {}) };
    if (Math.abs(rest[1]) < 0.1) throw new Error('unexpected rest height');
  }
  g.json.scenes = [{ nodes: bones.map((_, i) => i) }];
  g.json.scene = 0;
  const size = g.write(path.join(DST, 'clips.glb'));
  fs.writeFileSync(path.join(DST, 'clips.json'), `${JSON.stringify({ hipHeight: +rigs.sentinel.joints.find((j) => j.name === 'Hips').t[1].toFixed(4), clips: info }, null, 1)}\n`);
  console.log('clips', `${(size / 1024).toFixed(0)} KB`, JSON.stringify(info));
}
