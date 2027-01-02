/**
 * The files both engines of the trial draw (docs/ENGINE-TRIAL.md): `node tools/engines/assets.mjs <folder of capture.cjs>` writes `public/engines/files/`.
 * People: the one-mesh figures of a running match of Dev Top with their painted pictures, and the app's own clips. Street: the game's model, unpacked numbers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const { PNG } = createRequire(import.meta.url)('pngjs');
const root = path.join(import.meta.dirname, '../..');
const out = path.join(root, 'public/engines/files');
const from = process.argv[2];
fs.mkdirSync(out, { recursive: true });

/* ---- a small writer of .glb: whole numbers and floats, nothing packed, so that every engine reads the same */
function glb({ meshes, nodes, skins = [], animations = [], scene }) {
  const parts = []; const views = []; const accessors = []; let at = 0;
  const put = (array, type, extra = {}, target) => {
    const b = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
    views.push({ buffer: 0, byteOffset: at, byteLength: b.length, ...(target ? { target } : {}) });
    parts.push(b); at += b.length; while (at % 4) { parts.push(Buffer.alloc(1)); at += 1; }
    accessors.push({ bufferView: views.length - 1, componentType: array instanceof Float32Array ? 5126 : array instanceof Uint16Array ? 5123 : array instanceof Uint32Array ? 5125 : 5121, count: array.length / size, type, ...extra });
    return accessors.length - 1;
  };
  const range = (a, n) => { const min = Array(n).fill(Infinity); const max = Array(n).fill(-Infinity); for (let i = 0; i < a.length; i += 1) { min[i % n] = Math.min(min[i % n], a[i]); max[i % n] = Math.max(max[i % n], a[i]); } return { min, max }; };
  const json = {
    asset: { version: '2.0', generator: 'tools/engines' }, scene: 0, scenes: [{ nodes: scene }], nodes,
    materials: meshes.map((m) => ({ name: m.name })),
    meshes: meshes.map((m, i) => ({ name: m.name, primitives: [{ material: i, indices: put(m.index, 'SCALAR', {}, 34963), attributes: Object.fromEntries(Object.entries(m.attributes).map(([k, [a, t, x]]) => [k, put(a, t, { ...(k === 'POSITION' ? range(a, 3) : {}), ...x }, 34962)])) }] })),
  };
  if (skins.length) json.skins = skins.map((s) => ({ joints: s.joints, skeleton: s.skeleton, inverseBindMatrices: put(s.inverse, 'MAT4') }));
  if (animations.length) json.animations = animations.map((a) => ({ name: a.name, samplers: a.tracks.map((t) => ({ input: put(t.times, 'SCALAR', range(t.times, 1)), output: put(t.values, t.path === 'rotation' ? 'VEC4' : 'VEC3'), interpolation: 'LINEAR' })), channels: a.tracks.map((t, i) => ({ sampler: i, target: { node: t.node, path: t.path } })) }));
  json.bufferViews = views; json.accessors = accessors; json.buffers = [{ byteLength: at }];
  let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 32)]);
  const head = Buffer.alloc(20); head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16);
  const mid = Buffer.alloc(8); mid.writeUInt32LE(at); mid.write('BIN\0', 4);
  return Buffer.concat([head, text, mid, ...parts]);
}
globalThis.self ??= globalThis;
const load = (f) => { const b = fs.readFileSync(path.join(root, f)); return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
const list = (a, n = a.itemSize) => { const r = new Float32Array(a.count * n); for (let i = 0; i < a.count; i += 1) for (let k = 0; k < n; k += 1) r[i * n + k] = a.getComponent(i, k); return r; };

/* ---- the street */
const street = await load('assets/games/giantball/street.glb');
street.scene.updateMatrixWorld(true);
const built = [];
street.scene.traverse((o) => {
  if (!o.isMesh || o.name === 'board') return;
  const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
  const attributes = { POSITION: [list(g.attributes.position), 'VEC3'] };
  if (g.attributes.uv) attributes.TEXCOORD_0 = [list(g.attributes.uv), 'VEC2'];
  else if (g.attributes.uv1) attributes.TEXCOORD_0 = [list(g.attributes.uv1), 'VEC2'];
  if (g.attributes.uv1) attributes.TEXCOORD_1 = [list(g.attributes.uv1), 'VEC2'];
  if (g.attributes.color) attributes.COLOR_0 = [Uint8Array.from(list(g.attributes.color, 4).map((v, i) => (i % 4 === 3 ? 255 : Math.round(v * 255)))), 'VEC4', { normalized: true }];
  built.push({ name: o.name, index: Uint32Array.from(g.index.array), attributes });
});
fs.writeFileSync(path.join(out, 'street.glb'), glb({ meshes: built, nodes: built.map((m, i) => ({ name: m.name, mesh: i })), scene: built.map((_, i) => i) }));
for (const f of ['tiles', 'light', 'signs', 'asphalt']) fs.copyFileSync(path.join(root, `assets/games/giantball/${f}.jpg`), path.join(out, `${f}.jpg`));

/* ---- people */
const clean = (n) => n.replace(/[^\w]/g, '');
const [everyday, ball] = [await load('assets/avatars/clips.glb'), await load('assets/games/dodgeball/clips.glb')];
const clipOf = (file, name) => file.animations.find((a) => a.name === name);
const count = fs.readdirSync(from).filter((f) => /^\d+\.json$/.test(f)).length;
const info = [];
for (let n = 0; n < count; n += 1) {
  const d = JSON.parse(fs.readFileSync(path.join(from, `${n}.json`), 'utf8'));
  const woman = d.rootScale[0] < 0.9;
  const world = d.bones.map((b) => new THREE.Matrix4().fromArray(b.inv).invert());
  const local = d.bones.map((b, i) => { const m = b.parent < 0 ? world[i].clone() : world[b.parent].clone().invert().multiply(world[i]); const [p, q, s] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]; m.decompose(p, q, s); return { p, q, s }; });
  const nodes = d.bones.map((b, i) => ({ name: clean(b.name), translation: local[i].p.toArray(), rotation: local[i].q.toArray(), scale: local[i].s.toArray(), children: d.bones.flatMap((c, k) => (c.parent === i ? [k] : [])) }));
  for (const x of nodes) if (!x.children.length) delete x.children;
  const tops = d.bones.flatMap((b, i) => (b.parent < 0 ? [i] : []));
  const [mesh, rig, whole] = [nodes.length, nodes.length + 1, nodes.length + 2];
  nodes.push({ name: 'body', mesh: 0, skin: 0 }, { name: 'rig', children: [...tops, mesh], scale: d.rootScale }, { name: 'man', children: [rig] });
  const hips = d.bones.findIndex((b) => /Hips$/.test(b.name));
  const clips = [[clipOf(everyday, woman ? 'Idle.f' : 'Idle'), 'idle', woman], [clipOf(everyday, woman ? 'Run.f' : 'Run'), 'run', woman], [clipOf(ball, 'Jump'), 'jump', false]].map(([c, name, own]) => ({
    name,
    tracks: c.tracks.flatMap((t) => {
      const [bone, prop] = t.name.split('.');
      const node = d.bones.findIndex((b) => clean(b.name) === clean(bone));
      if (node < 0 || (prop === 'position' && node !== hips) || prop === 'scale') return [];
      const ratio = prop === 'position' && !own ? local[hips].p.y / 1.1503911 : 1;
      return [{ node, path: prop === 'position' ? 'translation' : 'rotation', times: Float32Array.from(t.times), values: Float32Array.from(t.values, (v) => v * ratio) }];
    }),
  }));
  const wide = (a, k) => Float32Array.from({ length: (a.length / k) * 3 }, (_, i) => a[Math.floor(i / 3) * k + (i % 3)]);
  const normal = wide(d.nor, d.nor.length / (d.pos.length / 3));
  for (let i = 0; i < normal.length; i += 3) { const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1; normal[i] /= l; normal[i + 1] /= l; normal[i + 2] /= l; }
  // the locks' own brightness goes above 1: half of it is stored
  const color = Uint8Array.from({ length: (d.col.length / 3) * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.min(255, Math.round(d.col[Math.floor(i / 4) * 3 + (i % 4)] * 127.5))));
  const body = { name: 'body', index: d.idx.length && d.pos.length / 3 < 65536 ? Uint16Array.from(d.idx) : Uint32Array.from(d.idx), attributes: {
    POSITION: [Float32Array.from(d.pos), 'VEC3'], NORMAL: [normal, 'VEC3'], TEXCOORD_0: [Float32Array.from(d.uv), 'VEC2'], COLOR_0: [color, 'VEC4', { normalized: true }],
    JOINTS_0: [Uint8Array.from(d.ji), 'VEC4'], WEIGHTS_0: [Float32Array.from(d.jw), 'VEC4'] } };
  fs.writeFileSync(path.join(out, `man${n}.glb`), glb({ meshes: [body], nodes, scene: [whole], skins: [{ joints: d.bones.map((_, i) => i), skeleton: tops[0], inverse: Float32Array.from(d.bones.flatMap((b) => b.inv)) }], animations: clips }));
  // one's own figure keeps 1024 dots, the others get 512
  const px = Buffer.from(d.px, 'base64'); const k = n === 0 ? 1 : 2; const s = d.size / k;
  const png = new PNG({ width: s, height: s });
  for (let y = 0; y < s; y += 1) for (let x = 0; x < s; x += 1) for (let c = 0; c < 4; c += 1) {
    let sum = 0; for (let b = 0; b < k; b += 1) for (let a = 0; a < k; a += 1) sum += px[((y * k + b) * d.size + x * k + a) * 4 + c];
    png.data[(y * s + x) * 4 + c] = Math.round(sum / (k * k));
  }
  fs.writeFileSync(path.join(out, `man${n}.png`), PNG.sync.write(png, { deflateLevel: 9 }));
  info.push(`${d.idx.length / 3}`);
}
console.log('triangles of the people:', info.join(' '), '| street:', built.map((m) => `${m.name} ${m.index.length / 3}`).join(' '));
