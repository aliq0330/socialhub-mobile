/**
 * Small models for the 3D games from downloaded CC0 files (assets/games/THIRD_PARTY.md): the wanted meshes of glTF/GLB files, thinned out for
 * phones and packed into one GLB without pictures. A palette picture (Kenney's kits) becomes colours of the points.
 * Usage: node tools/games/build_models.mjs <list.json> <out.glb>
 * list.json: [{ "name": "windmill", "file": "/…/windmill.glb", "node": "windmill" (default: everything), "triangles": 4000, "palette": "/…/colormap.png", "scale": 1, "floor": true }]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { MeshoptSimplifier } from 'meshoptimizer';
import { PNG } from 'pngjs';

const [, , listFile, outFile] = process.argv;
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function open(file) {
  const raw = readFileSync(file);
  if (raw.toString('latin1', 0, 4) !== 'glTF') { const g = JSON.parse(raw); return { g, bin: readFileSync(join(dirname(file), decodeURIComponent(g.buffers[0].uri))) }; }
  const n = raw.readUInt32LE(12);
  return { g: JSON.parse(raw.toString('utf8', 20, 20 + n)), bin: raw.subarray(28 + n) };
}
function read({ g, bin }, i) {
  const a = g.accessors[i]; const v = g.bufferViews[a.bufferView]; const T = TYPES[a.componentType]; const w = WIDE[a.type];
  const step = v.byteStride ?? w * T.BYTES_PER_ELEMENT; const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const out = new T(a.count * w);
  for (let k = 0; k < a.count; k += 1) out.set(new T(bin.buffer.slice(bin.byteOffset + at + k * step, bin.byteOffset + at + k * step + w * T.BYTES_PER_ELEMENT)), k * w);
  return out;
}
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c += 1) for (let r = 0; r < 4; r += 1) for (let k = 0; k < 4; k += 1) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function matrix(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1]; const s = n.scale ?? [1, 1, 1]; const t = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
}

const views = []; const accs = []; const meshes = []; const nodes = []; const parts = []; let size = 0;
function put(data, type, componentType, target, extra = {}) {
  const pad = -size & 3; if (pad) { parts.push(Buffer.alloc(pad)); size += pad; }
  views.push({ buffer: 0, byteOffset: size, byteLength: data.byteLength, target });
  parts.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength)); size += data.byteLength;
  accs.push({ bufferView: views.length - 1, componentType, count: data.length / WIDE[type], type, ...extra });
  return accs.length - 1;
}

await MeshoptSimplifier.ready;
for (const want of JSON.parse(readFileSync(listFile))) {
  const doc = open(want.file); const { g } = doc;
  const pos = []; const nor = []; const uv = []; const idx = [];
  const walk = (i, m, inside) => {
    const n = g.nodes[i]; const at = mul(m, matrix(n)); const on = inside || !want.node || n.name === want.node;
    if (on && n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      const P = read(doc, p.attributes.POSITION); const N = read(doc, p.attributes.NORMAL); const U = p.attributes.TEXCOORD_0 === undefined ? null : read(doc, p.attributes.TEXCOORD_0);
      const base = pos.length / 3;
      for (let k = 0; k < P.length; k += 3) {
        const [x, y, z] = [P[k], P[k + 1], P[k + 2]]; const [a, b, c] = [N[k], N[k + 1], N[k + 2]];
        pos.push(at[0] * x + at[4] * y + at[8] * z + at[12], at[1] * x + at[5] * y + at[9] * z + at[13], at[2] * x + at[6] * y + at[10] * z + at[14]);
        const q = [at[0] * a + at[4] * b + at[8] * c, at[1] * a + at[5] * b + at[9] * c, at[2] * a + at[6] * b + at[10] * c]; const l = Math.hypot(...q) || 1;
        nor.push(q[0] / l, q[1] / l, q[2] / l); uv.push(U ? U[(k / 3) * 2] : 0, U ? U[(k / 3) * 2 + 1] : 0);
      }
      for (const k of p.indices === undefined ? Array.from({ length: P.length / 3 }, (_, k2) => k2) : read(doc, p.indices)) idx.push(k + base);
    }
    // A named node leaves its children out only when they are asked for by themselves.
    for (const c of n.children ?? []) if (!(want.without ?? []).includes(g.nodes[c].name)) walk(c, want.local && on ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] : at, on);
  };
  const one = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  if (want.local) { const i = g.nodes.findIndex((n) => n.name === want.node); delete g.nodes[i].translation; walk(i, one, false); }
  else for (const r of g.scenes[g.scene ?? 0].nodes) walk(r, one, false);
  if (idx.length === 0) throw new Error(`nothing in ${want.name}`);
  let index = new Uint32Array(idx); const P = new Float32Array(pos); const N = new Float32Array(nor); const U = new Float32Array(uv);
  const s = want.scale ?? 1; for (let k = 0; k < P.length; k += 1) P[k] *= s;
  if (want.floor) { let low = Infinity; for (let k = 1; k < P.length; k += 3) low = Math.min(low, P[k]); for (let k = 1; k < P.length; k += 3) P[k] -= low; }
  if (want.triangles && index.length / 3 > want.triangles) {
    const A = new Float32Array((P.length / 3) * 5); for (let k = 0; k < P.length / 3; k += 1) A.set([N[k * 3], N[k * 3 + 1], N[k * 3 + 2], U[k * 2], U[k * 2 + 1]], k * 5);
    [index] = MeshoptSimplifier.simplifyWithAttributes(index, P, 3, A, 5, [0.4, 0.4, 0.4, 0.6, 0.6], null, want.triangles * 3, 0.2, ['Permissive', 'Prune']);
  }
  // Only the points that are still used.
  const map = new Map(); const order = []; const I = new (P.length / 3 > 65535 ? Uint32Array : Uint16Array)(index.length);
  index.forEach((v, k) => { let n = map.get(v); if (n === undefined) { n = order.length; map.set(v, n); order.push(v); } I[k] = n; });
  const pick = (src, w) => { const o = new Float32Array(order.length * w); order.forEach((v, k) => { for (let j = 0; j < w; j += 1) o[k * w + j] = src[v * w + j]; }); return o; };
  const p2 = pick(P, 3); const u2 = pick(U, 2); const lo = [0, 1, 2].map((j) => p2.reduce((m, v, k) => (k % 3 === j ? Math.min(m, v) : m), Infinity)); const hi = [0, 1, 2].map((j) => p2.reduce((m, v, k) => (k % 3 === j ? Math.max(m, v) : m), -Infinity));
  const attributes = { POSITION: put(p2, 'VEC3', 5126, 34962, { min: lo, max: hi }), NORMAL: put(pick(N, 3), 'VEC3', 5126, 34962) };
  if (want.palette && existsSync(want.palette)) {
    const png = PNG.sync.read(readFileSync(want.palette)); const c = new Float32Array(order.length * 3);
    const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    for (let k = 0; k < order.length; k += 1) { const x = Math.min(png.width - 1, Math.floor((((u2[k * 2] % 1) + 1) % 1) * png.width)); const y = Math.min(png.height - 1, Math.floor((((u2[k * 2 + 1] % 1) + 1) % 1) * png.height)); for (let j = 0; j < 3; j += 1) c[k * 3 + j] = lin(png.data[(y * png.width + x) * 4 + j] / 255); }
    attributes.COLOR_0 = put(c, 'VEC3', 5126, 34962);
  } else if (!want.plain) attributes.TEXCOORD_0 = put(u2, 'VEC2', 5126, 34962);
  meshes.push({ name: want.name, primitives: [{ attributes, indices: put(I, 'SCALAR', I instanceof Uint32Array ? 5125 : 5123, 34963) }] });
  nodes.push({ name: want.name, mesh: meshes.length - 1 });
  console.log(want.name, index.length / 3, 'triangles', lo.map((v) => v.toFixed(2)).join(' '), '|', hi.map((v) => v.toFixed(2)).join(' '));
}
if (size & 3) { parts.push(Buffer.alloc(-size & 3)); size += -size & 3; }
let doc = Buffer.from(JSON.stringify({ asset: { version: '2.0', copyright: 'CC0 1.0, see assets/games/THIRD_PARTY.md' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors: accs, bufferViews: views, buffers: [{ byteLength: size }] }));
doc = Buffer.concat([doc, Buffer.alloc(-doc.length & 3, 32)]);
const head = Buffer.alloc(20); head.write('glTF', 0, 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + doc.length + size, 8); head.writeUInt32LE(doc.length, 12); head.write('JSON', 16, 'latin1');
const mid = Buffer.alloc(8); mid.writeUInt32LE(size, 0); mid.write('BIN\0', 4, 'latin1');
writeFileSync(outFile, Buffer.concat([head, doc, mid, ...parts]));
console.log(outFile, Math.round((28 + doc.length + size) / 1024), 'KB');
