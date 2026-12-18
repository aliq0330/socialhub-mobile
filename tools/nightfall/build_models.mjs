#!/usr/bin/env node
/**
 * NIGHTFALL model build: turns the Quaternius CC0 sources (assets/nightfall/THIRD_PARTY.md) into small GLB files for phones.
 *
 *   node tools/nightfall/build_models.mjs <source folder> assets/nightfall/models
 *
 * <source folder> holds the downloaded packs as they come from the author's shared folders:
 *   ugp/obj/<Name>.obj + .mtl         Ultimate Gun Pack (OBJ)
 *   umc/Swat.gltf                     Ultimate Modular Characters (glTF, skinned, 24 clips)
 *   toon/env/<Name>.gltf              Toon Shooter Game Kit environment (glTF)
 *
 * Output (no textures, colours are baked into COLOR_0 so a phone never decodes an image for them):
 *   weapons/<id>.glb   one mesh, metres, barrel along -Z, origin at the grip; weapons.json: muzzle + grip + length
 *   soldier.glb        the SWAT character, only the clips the game plays (others removed with their data)
 *   props/<id>.glb     one mesh per prop, recoloured to the night district palette; props.json: bounding boxes
 * The script uses no packages: the formats it writes are plain glTF 2.0 binary.
 */
import fs from 'node:fs';
import path from 'node:path';

const [, , SRC, DST] = process.argv;
if (!SRC || !DST) {
  console.error('usage: node tools/nightfall/build_models.mjs <source folder> <output folder>');
  process.exit(1);
}

// ---------------------------------------------------------------- weapons
/** id: [source OBJ, real length in metres, grip position along the length from the back (0..1), grip height from the bottom (0..1)] */
const WEAPONS = {
  volk: ['AssaultRifle_2', 0.88, 0.47, 0.62],
  talon: ['AssaultRifle2_2', 0.84, 0.44, 0.6],
  hornet: ['SubmachineGun_5', 0.62, 0.52, 0.62],
  longbow: ['SniperRifle_3', 1.18, 0.4, 0.62],
  breacher: ['Shotgun_1', 1.0, 0.33, 0.6],
  viper: ['Pistol_5', 0.19, 0.22, 0.55],
  judge: ['Pistol_4', 0.27, 0.25, 0.6],
  knife: ['Bayonet', 0.3, 0.16, 0.5],
};

function parseMtl(text) {
  const out = {};
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'newmtl') cur = out[p[1]] = [0.6, 0.6, 0.6];
    else if (p[0] === 'Kd' && cur) cur.splice(0, 3, +p[1], +p[2], +p[3]);
  }
  return out;
}

/** Flat-shaded triangles with one colour per face: positions, normals and colours, non-indexed then welded. */
function parseObj(text, mtl) {
  const v = [];
  const tris = [];
  let color = [0.6, 0.6, 0.6];
  for (const line of text.split(/\r?\n/)) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'usemtl') color = mtl[p[1]] ?? [0.6, 0.6, 0.6];
    else if (p[0] === 'f') {
      const idx = p.slice(1).map((s) => {
        const i = parseInt(s.split('/')[0], 10);
        return i < 0 ? v.length + i : i - 1;
      });
      for (let k = 1; k + 1 < idx.length; k++) tris.push({ a: v[idx[0]], b: v[idx[k]], c: v[idx[k + 1]], color });
    }
  }
  return tris;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Triangles -> indexed flat mesh (vertices shared only where position, normal and colour match). */
function weld(tris) {
  const key = new Map();
  const pos = [];
  const nor = [];
  const col = [];
  const index = [];
  for (const t of tris) {
    const n = norm(cross(sub(t.b, t.a), sub(t.c, t.a)));
    for (const p of [t.a, t.b, t.c]) {
      const c = t.color.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255));
      const k = `${p.map((x) => x.toFixed(5))}|${n.map((x) => x.toFixed(3))}|${c}`;
      let i = key.get(k);
      if (i === undefined) {
        i = pos.length / 3;
        key.set(k, i);
        pos.push(...p);
        nor.push(...n);
        col.push(...c, 255);
      }
      index.push(i);
    }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), color: new Uint8Array(col), index: pos.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index) };
}

function bounds(position) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], position[i + k]);
      max[k] = Math.max(max[k], position[i + k]);
    }
  }
  return { min, max };
}

// ---------------------------------------------------------------- GLB writer
function align4(n) {
  return (n + 3) & ~3;
}

/** A static GLB: one node + one mesh per part, vertex colours, one unlit-free standard material shared by all. */
function writeStaticGlb(file, parts, materialProps = {}) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [];
  const accessors = [];
  const add = (arr, target, type, componentType, extra = {}) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const padded = align4(bytes.length);
    const buf = new Uint8Array(padded);
    buf.set(bytes);
    chunks.push(buf);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
    offset += padded;
    const count = arr.length / { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
    accessors.push({ bufferView: bufferViews.length - 1, componentType, count, type, ...extra });
    return accessors.length - 1;
  };
  const meshes = [];
  const nodes = [];
  for (const part of parts) {
    const b = bounds(part.position);
    const pa = add(part.position, 34962, 'VEC3', 5126, { min: b.min, max: b.max });
    const na = add(part.normal, 34962, 'VEC3', 5126);
    const ca = add(part.color, 34962, 'VEC4', 5121, { normalized: true });
    const ia = add(part.index, 34963, 'SCALAR', part.index instanceof Uint32Array ? 5125 : 5123);
    meshes.push({ name: part.name, primitives: [{ attributes: { POSITION: pa, NORMAL: na, COLOR_0: ca }, indices: ia, material: 0 }] });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
  }
  const json = {
    asset: { version: '2.0', generator: 'socialhub tools/nightfall/build_models.mjs' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials: [{ name: 'vertex', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: materialProps.metallic ?? 0.3, roughnessFactor: materialProps.roughness ?? 0.6 } }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  writeGlb(file, json, concat(chunks, offset));
}

function concat(chunks, total) {
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

function writeGlb(file, json, bin) {
  const jsonBytes = Buffer.from(JSON.stringify(json));
  const jsonLen = align4(jsonBytes.length);
  const binLen = align4(bin.length);
  const total = 12 + 8 + jsonLen + 8 + binLen;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonLen, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBytes.copy(out, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLen);
  out.writeUInt32LE(binLen, 20 + jsonLen);
  out.writeUInt32LE(0x004e4942, 24 + jsonLen);
  Buffer.from(bin.buffer, bin.byteOffset, bin.byteLength).copy(out, 28 + jsonLen);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, out);
}

// ---------------------------------------------------------------- glTF reader
function readGltf(file) {
  const raw = fs.readFileSync(file);
  if (raw.readUInt32LE(0) === 0x46546c67) {
    const jsonLen = raw.readUInt32LE(12);
    const json = JSON.parse(raw.subarray(20, 20 + jsonLen).toString());
    const bin = raw.subarray(28 + jsonLen);
    return { json, bin: new Uint8Array(bin.buffer, bin.byteOffset, bin.byteLength) };
  }
  const json = JSON.parse(raw.toString());
  const uri = json.buffers[0].uri;
  const data = uri.startsWith('data:') ? Buffer.from(uri.split(',')[1], 'base64') : fs.readFileSync(path.join(path.dirname(file), uri));
  return { json, bin: new Uint8Array(data.buffer, data.byteOffset, data.byteLength) };
}

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const READERS = { 5126: [Float32Array, 4], 5125: [Uint32Array, 4], 5123: [Uint16Array, 2], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5120: [Int8Array, 1] };

function readAccessor(json, bin, index) {
  const acc = json.accessors[index];
  const view = json.bufferViews[acc.bufferView];
  const [Ctor, size] = READERS[acc.componentType];
  const comps = COMPONENTS[acc.type];
  const stride = view.byteStride ?? comps * size;
  const base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const out = new Float64Array(acc.count * comps);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  for (let i = 0; i < acc.count; i++) {
    for (let k = 0; k < comps; k++) {
      const o = base + i * stride + k * size;
      let val;
      switch (acc.componentType) {
        case 5126: val = dv.getFloat32(o, true); break;
        case 5125: val = dv.getUint32(o, true); break;
        case 5123: val = dv.getUint16(o, true); break;
        case 5121: val = dv.getUint8(o); break;
        case 5122: val = dv.getInt16(o, true); break;
        default: val = dv.getInt8(o);
      }
      out[i * comps + k] = val;
    }
  }
  void Ctor;
  return out;
}

function mat4Compose(t = [0, 0, 0], r = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = r;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
function mat4Mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
const xform = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/** Every mesh of a static glTF scene as world-space triangles, with the material's base colour (after `recolor`). */
function gltfTriangles(file, recolor) {
  const { json, bin } = readGltf(file);
  const tris = [];
  const visit = (ni, parent) => {
    const n = json.nodes[ni];
    const local = n.matrix ?? mat4Compose(n.translation, n.rotation, n.scale);
    const m = mat4Mul(parent, local);
    if (n.mesh !== undefined && n.skin === undefined) {
      for (const prim of json.meshes[n.mesh].primitives) {
        const pos = readAccessor(json, bin, prim.attributes.POSITION);
        const idx = prim.indices !== undefined ? readAccessor(json, bin, prim.indices) : Float64Array.from({ length: pos.length / 3 }, (_, i) => i);
        const mat = json.materials?.[prim.material ?? -1];
        const name = mat?.name ?? '';
        const base = mat?.pbrMetallicRoughness?.baseColorFactor ?? [0.6, 0.6, 0.6, 1];
        const color = recolor(name, base.slice(0, 3));
        const P = (i) => xform(m, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
        for (let i = 0; i + 2 < idx.length; i += 3) tris.push({ a: P(idx[i]), b: P(idx[i + 1]), c: P(idx[i + 2]), color });
      }
    }
    for (const c of n.children ?? []) visit(c, m);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes) visit(root, mat4Compose());
  return tris;
}

// ---------------------------------------------------------------- weapons build
function buildWeapons() {
  const meta = {};
  for (const [id, [src, length, gripX, gripY]] of Object.entries(WEAPONS)) {
    const dir = path.join(SRC, 'ugp', 'obj');
    const mtl = parseMtl(fs.readFileSync(path.join(dir, `${src}.mtl`), 'utf8'));
    // Muted gunmetal: the pack's near-black reads as a hole at night; lift it a little and keep wood/polymer tones.
    for (const k of Object.keys(mtl)) mtl[k] = mtl[k].map((c) => 0.05 + c * 0.9);
    const tris = parseObj(fs.readFileSync(path.join(dir, `${src}.obj`), 'utf8'), mtl);
    // Source: length along +X (barrel at +X), up +Y. Target: barrel along -Z, up +Y, metres, origin at the grip.
    const all = tris.flatMap((t) => [t.a, t.b, t.c]);
    const min = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])));
    const max = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])));
    const s = length / (max[0] - min[0]);
    const origin = [min[0] + (max[0] - min[0]) * gripX, min[1] + (max[1] - min[1]) * gripY, (min[2] + max[2]) / 2];
    const map = (p) => [(p[2] - origin[2]) * s, (p[1] - origin[1]) * s, -(p[0] - origin[0]) * s];
    const out = tris.map((t) => ({ a: map(t.a), b: map(t.b), c: map(t.c), color: t.color }));
    // Muzzle: the front-most vertices, averaged.
    const front = Math.min(...out.flatMap((t) => [t.a[2], t.b[2], t.c[2]]));
    const near = out.flatMap((t) => [t.a, t.b, t.c]).filter((p) => p[2] < front + length * 0.015);
    const muzzle = [0, 1, 2].map((k) => near.reduce((acc, p) => acc + p[k], 0) / near.length);
    const mesh = weld(out);
    writeStaticGlb(path.join(DST, 'weapons', `${id}.glb`), [{ name: id, ...mesh }], { metallic: 0.55, roughness: 0.45 });
    meta[id] = { source: src, length, muzzle: muzzle.map((x) => +x.toFixed(4)), triangles: mesh.index.length / 3 };
  }
  fs.writeFileSync(path.join(DST, 'weapons', 'weapons.json'), JSON.stringify(meta, null, 1));
  return meta;
}

// ---------------------------------------------------------------- props build
/** Material name (Toon Shooter Kit) -> night district colour. Anything unlisted is darkened and desaturated. */
const PALETTE = {
  red: [0.32, 0.09, 0.07], blue: [0.1, 0.14, 0.2], green: [0.16, 0.2, 0.13], yellow: [0.42, 0.33, 0.1], orange: [0.5, 0.2, 0.05],
  white: [0.55, 0.55, 0.52], black: [0.05, 0.05, 0.05], grey: [0.28, 0.28, 0.28], gray: [0.28, 0.28, 0.28], metal: [0.32, 0.32, 0.33],
  wood: [0.26, 0.18, 0.11], brown: [0.22, 0.15, 0.1], light: [1.0, 0.85, 0.55], glass: [0.12, 0.16, 0.18], sand: [0.36, 0.31, 0.22],
  rust: [0.3, 0.14, 0.07], tire: [0.04, 0.04, 0.04], rubber: [0.04, 0.04, 0.04], concrete: [0.34, 0.33, 0.31], cardboard: [0.36, 0.27, 0.16],
};
function recolorProp(name, base) {
  const n = name.toLowerCase();
  for (const [k, c] of Object.entries(PALETTE)) if (n.includes(k)) return c;
  const l = (base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11) * 0.55;
  return base.map((c) => l * 0.6 + c * 0.4 * 0.55);
}

/** id: [source glTF, target size of the longest side in metres (null: keep), y-rotation in quarter turns, colour override] */
const PROPS = {
  car_wreck: ['Debris_BrokenCar', 4.4, 0],
  apc_wreck: ['Tank', 4.4, 0, [0.17, 0.19, 0.13]],
  barrier: ['Barrier_Large', 3.0, 0, [0.36, 0.35, 0.33]],
  barrier_small: ['Barrier_Single', 1.6, 0, [0.36, 0.35, 0.33]],
  sandbags: ['SackTrench', 3.2, 0],
  sandbags_small: ['SackTrench_Small', 1.6, 0],
  street_light: ['StreetLight', 5.2, 0],
  pallet: ['Pallet', 1.2, 0],
  pallet_broken: ['Pallet_Broken', 1.2, 0],
  water_tower: ['WaterTank_Platform', 6.0, 0],
  pipes: ['Pipes', 4.0, 0],
  dumpster: ['TrashContainer', 2.0, 0, [0.14, 0.18, 0.14]],
  tires: ['Debris_Tires', 1.4, 0],
  debris: ['Debris_Pile', 2.4, 0],
  barrel: ['ExplodingBarrel', 0.95, 0],
  cone: ['TrafficCone', 0.7, 0],
  fence: ['MetalFence', 3.0, 0],
  boxes: ['CardboardBoxes_1', 1.4, 0],
  crate: ['Crate', 1.1, 0],
  gas_tank: ['GasTank', 1.2, 0],
};

function buildProps() {
  const meta = {};
  for (const [id, [src, size, quarter, color]] of Object.entries(PROPS)) {
    const recolor = (name, base) => (color && !/light|glass|tire|black/i.test(name) ? color : recolorProp(name, base));
    let tris = gltfTriangles(path.join(SRC, 'toon', 'env', `${src}.gltf`), recolor);
    const all = tris.flatMap((t) => [t.a, t.b, t.c]);
    const min = [0, 1, 2].map((k) => Math.min(...all.map((p) => p[k])));
    const max = [0, 1, 2].map((k) => Math.max(...all.map((p) => p[k])));
    const longest = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const s = size ? size / longest : 1;
    const cx = (min[0] + max[0]) / 2;
    const cz = (min[2] + max[2]) / 2;
    const rot = (p) => {
      let [x, z] = [p[0] - cx, p[2] - cz];
      for (let q = 0; q < quarter; q++) [x, z] = [z, -x];
      return [x * s, (p[1] - min[1]) * s, z * s];
    };
    tris = tris.map((t) => ({ a: rot(t.a), b: rot(t.b), c: rot(t.c), color: t.color }));
    const mesh = weld(tris);
    const b = bounds(mesh.position);
    writeStaticGlb(path.join(DST, 'props', `${id}.glb`), [{ name: id, ...mesh }], { metallic: 0.15, roughness: 0.75 });
    meta[id] = { source: src, min: b.min.map((x) => +x.toFixed(3)), max: b.max.map((x) => +x.toFixed(3)), triangles: mesh.index.length / 3 };
  }
  fs.writeFileSync(path.join(DST, 'props', 'props.json'), JSON.stringify(meta, null, 1));
  return meta;
}

// ---------------------------------------------------------------- character build
const KEEP_CLIPS = ['Idle_Gun', 'Idle_Gun_Pointing', 'Idle_Gun_Shoot', 'Gun_Shoot', 'Walk', 'Run', 'Run_Back', 'Run_Left', 'Run_Right', 'Run_Shoot', 'Death', 'HitRecieve', 'Interact', 'Idle_Neutral', 'Roll'];

function buildCharacter() {
  const { json, bin } = readGltf(path.join(SRC, 'umc', 'Swat.gltf'));
  json.animations = (json.animations ?? []).filter((a) => KEEP_CLIPS.includes(a.name));
  // Repack only the buffer views that accessors still use.
  const usedAccessors = new Set();
  const mark = (i) => i !== undefined && usedAccessors.add(i);
  for (const m of json.meshes) for (const p of m.primitives) {
    Object.values(p.attributes).forEach(mark);
    mark(p.indices);
    for (const t of p.targets ?? []) Object.values(t).forEach(mark);
  }
  for (const s of json.skins ?? []) mark(s.inverseBindMatrices);
  for (const a of json.animations) for (const smp of a.samplers) {
    mark(smp.input);
    mark(smp.output);
  }
  const accMap = new Map();
  const accessors = [];
  const viewMap = new Map();
  const views = [];
  const chunks = [];
  let offset = 0;
  [...usedAccessors].sort((a, b) => a - b).forEach((ai) => {
    const acc = { ...json.accessors[ai] };
    const vi = acc.bufferView;
    if (!viewMap.has(vi)) {
      const v = json.bufferViews[vi];
      const bytes = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
      const padded = new Uint8Array(align4(bytes.length));
      padded.set(bytes);
      chunks.push(padded);
      views.push({ ...v, buffer: 0, byteOffset: offset });
      viewMap.set(vi, views.length - 1);
      offset += padded.length;
    }
    acc.bufferView = viewMap.get(vi);
    accMap.set(ai, accessors.length);
    accessors.push(acc);
  });
  const remap = (i) => accMap.get(i);
  for (const m of json.meshes) for (const p of m.primitives) {
    for (const k of Object.keys(p.attributes)) p.attributes[k] = remap(p.attributes[k]);
    if (p.indices !== undefined) p.indices = remap(p.indices);
    if (p.targets) p.targets = p.targets.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, remap(v)])));
  }
  for (const s of json.skins ?? []) if (s.inverseBindMatrices !== undefined) s.inverseBindMatrices = remap(s.inverseBindMatrices);
  for (const a of json.animations) for (const smp of a.samplers) {
    smp.input = remap(smp.input);
    smp.output = remap(smp.output);
  }
  json.accessors = accessors;
  json.bufferViews = views;
  json.buffers = [{ byteLength: offset }];
  delete json.images;
  delete json.textures;
  delete json.samplers;
  writeGlb(path.join(DST, 'soldier.glb'), json, concat(chunks, offset));
  const tris = json.meshes.reduce((n, m) => n + m.primitives.reduce((k, p) => k + json.accessors[p.indices].count / 3, 0), 0);
  return { clips: json.animations.map((a) => a.name), joints: json.skins?.[0]?.joints.length ?? 0, triangles: tris, materials: json.materials.map((m) => m.name) };
}

fs.mkdirSync(DST, { recursive: true });
const weapons = buildWeapons();
const props = buildProps();
const character = buildCharacter();
console.log(JSON.stringify({ weapons, props: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, { size: v.max.map((x, i) => +(x - v.min[i]).toFixed(2)), tris: v.triangles }])), character }, null, 1));
