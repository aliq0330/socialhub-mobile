#!/usr/bin/env node
/**
 * Venue prop pipeline, step 2: <work>/<id>.npz (convert.py) -> assets/venues/models/<id>.glb with two levels of detail, quantised (KHR_mesh_quantization).
 *
 *   node tools/venues/pack.mjs <models.json> <work dir> <output dir> [id ...]
 *
 * Both levels share one vertex buffer; the app draws the second one from a few metres away. Materials: `solid`, `cut` (leaves), `glass`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer';
import { writeGlb, readNpz } from './glb.mjs';

const [, , CFG, WORK, OUT, ...only] = process.argv;
const models = JSON.parse(fs.readFileSync(CFG, 'utf8'));
await S.ready;
await E.ready;
fs.mkdirSync(OUT, { recursive: true });
const CLASS = ['solid', 'cut', 'glass'];

function weld(d, tris) {
  const map = new Map();
  const src = [];
  const idx = new Uint32Array(tris.length * 3);
  let k = 0;
  const r = (v, s) => Math.round(v * s);
  for (const t of tris) {
    for (let c = 0; c < 3; c++) {
      const i = d.t[t * 3 + c];
      const key = `${r(d.p[i * 3], 1e4)},${r(d.p[i * 3 + 1], 1e4)},${r(d.p[i * 3 + 2], 1e4)},${r(d.n[i * 3], 6)},${r(d.n[i * 3 + 1], 6)},${r(d.n[i * 3 + 2], 6)},${r(d.uv[i * 2], 2048)},${r(d.uv[i * 2 + 1], 2048)}`;
      let j = map.get(key);
      if (j === undefined) {
        j = src.length;
        map.set(key, j);
        src.push(i);
      }
      idx[k++] = j;
    }
  }
  const n = src.length;
  const pos = new Float32Array(n * 3);
  const att = new Float32Array(n * 8);
  src.forEach((i, j) => {
    for (let c = 0; c < 3; c++) {
      pos[j * 3 + c] = d.p[i * 3 + c];
      att[j * 8 + c] = d.n[i * 3 + c];
      att[j * 8 + 5 + c] = d.v[i * 3 + c];
    }
    att[j * 8 + 3] = d.uv[i * 2];
    att[j * 8 + 4] = d.uv[i * 2 + 1];
  });
  const clean = [];
  for (let i = 0; i < k; i += 3) if (idx[i] !== idx[i + 1] && idx[i + 1] !== idx[i + 2] && idx[i] !== idx[i + 2]) clean.push(idx[i], idx[i + 1], idx[i + 2]);
  return { pos, att, idx: new Uint32Array(clean) };
}

const W = [0.6, 0.6, 0.6, 1.2, 1.2, 0.2, 0.3, 0.15];
function reduce(m, idx, target, cut) {
  if (idx.length <= target * 3) return idx;
  const goal = target * 3;
  let [out] = S.simplifyWithAttributes(idx, m.pos, 3, m.att, 8, W, null, goal, 0.6, cut ? ['LockBorder'].slice(1) : []);
  if (out.length > goal * 1.15) [out] = S.simplifyWithAttributes(idx, m.pos, 3, m.att, 8, W, null, goal, 1, ['Permissive', 'Prune']);
  if (out.length > goal * 1.6) {
    const [s] = S.simplifySloppy(idx, m.pos, 3, null, goal, 1);
    if (s.length > 0 && s.length < out.length) out = s;
  }
  return out;
}

/** Leaves are separate little cards: whole cards are left out instead of being crushed. */
function thin(m, idx, target) {
  const n = m.pos.length / 3;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  const byPos = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${m.pos[i * 3].toFixed(4)},${m.pos[i * 3 + 1].toFixed(4)},${m.pos[i * 3 + 2].toFixed(4)}`;
    if (byPos.has(k)) parent[find(i)] = find(byPos.get(k));
    else byPos.set(k, i);
  }
  for (let i = 0; i < idx.length; i += 3) {
    parent[find(idx[i])] = find(idx[i + 1]);
    parent[find(idx[i + 1])] = find(idx[i + 2]);
  }
  const groups = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const g = find(idx[i]);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const list = [...groups.values()];
  if (list.length < 12) return null;
  const share = target * 3 / idx.length;
  // an even spread over the plant: a fixed pseudo-random pick
  const picked = [];
  let count = 0;
  const order = list.map((g, i) => [((i * 2654435761) >>> 0) / 2 ** 32, g]).sort((a, b) => a[0] - b[0]);
  for (const [, g] of order) {
    if (count + g.length > target * 3) continue;
    picked.push(...g);
    count += g.length;
  }
  return { idx: new Uint32Array(picked), share };
}

/** The picked cards, each scaled about its own middle. */
function grown(m, idx, k) {
  const pos = Float32Array.from(m.pos);
  if (k <= 1.01) return { pos };
  const n = m.pos.length / 3;
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  for (let i = 0; i < idx.length; i += 3) {
    parent[find(idx[i])] = find(idx[i + 1]);
    parent[find(idx[i + 1])] = find(idx[i + 2]);
  }
  const groups = new Map();
  for (const v of new Set(idx)) {
    const g = find(v);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(v);
  }
  for (const g of groups.values()) {
    const c = [0, 1, 2].map((a) => g.reduce((s, v) => s + m.pos[v * 3 + a], 0) / g.length);
    for (const v of g) for (let a = 0; a < 3; a++) pos[v * 3 + a] = c[a] + (m.pos[v * 3 + a] - c[a]) * k;
  }
  return { pos };
}

const report = {};
for (const id of only.length ? only : Object.keys(models)) {
  const file = path.join(WORK, `${id}.npz`);
  if (!fs.existsSync(file)) {
    console.log('missing', id);
    continue;
  }
  const spec = models[id];
  const info = JSON.parse(fs.readFileSync(path.join(WORK, `${id}.json`), 'utf8'));
  const d = readNpz(fs.readFileSync(file));
  const total = d.k.length;
  const [t0, t1] = spec.tris ?? [1500, 500];
  const groups = [];
  for (let c = 0; c < 3; c++) {
    const tris = [];
    for (let i = 0; i < total; i++) if (Number(d.k[i]) === c) tris.push(i);
    if (!tris.length) continue;
    const m = weld(d, tris);
    const share = tris.length / total;
    const goal0 = Math.max(12, Math.round(t0 * share));
    const goal1 = Math.max(8, Math.round(t1 * share));
    let l0;
    let l1;
    if (c === 1 && (m.idx.length / 3 > goal0 || spec.src === 'tree')) {
      const near = thin(m, m.idx, goal0);
      const far = near && thin(m, near.idx, goal1);
      if (near && far) {
        // fewer cards, each a little larger, so the crown stays as full
        const all = near.share * far.share;
        const a = grown(m, near.idx, Math.min(2.1, 1.12 / Math.sqrt(Math.min(1, near.share))));
        const b = grown(m, far.idx, Math.min(3.4, 1.12 / Math.sqrt(Math.min(1, all))));
        const shift = m.pos.length / 3;
        m.pos = Float32Array.from([...a.pos, ...b.pos]);
        m.att = Float32Array.from([...m.att, ...m.att]);
        l0 = near.idx;
        l1 = far.idx.map((i) => i + shift);
      }
    }
    l0 ??= reduce(m, m.idx, goal0, c === 1);
    l1 ??= reduce(m, l0, goal1, c === 1);
    if (l1.length === 0) l1 = l0;
    // keep the used vertices, ordered for the vertex cache
    const remap = new Int32Array(m.pos.length / 3).fill(-1);
    let n = 0;
    const packed = [l0, l1].map((l) => {
      const o = new Uint32Array(l.length);
      l.forEach((v, i) => {
        if (remap[v] < 0) remap[v] = n++;
        o[i] = remap[v];
      });
      return o;
    });
    const p = new Float32Array(n * 3);
    const a = new Float32Array(n * 8);
    remap.forEach((j, i) => {
      if (j < 0) return;
      p.set(m.pos.subarray(i * 3, i * 3 + 3), j * 3);
      a.set(m.att.subarray(i * 8, i * 8 + 8), j * 8);
    });
    groups.push({ name: CLASS[c], pos: p, att: a, lods: packed });
  }
  const glb = writeGlb(groups, { rough: info.rough, nr: info.nr, size: info.size });
  fs.writeFileSync(path.join(OUT, `${id}.glb`), glb);
  report[id] = { lod: [0, 1].map((l) => groups.reduce((s, g) => s + g.lods[l].length / 3, 0)), kb: Math.round(glb.length / 1024), want: [t0, t1] };
}
for (const [id, r] of Object.entries(report)) if (only.length || r.lod[0] > r.want[0] * 1.3 || r.lod[1] > r.want[1] * 1.6) console.log(id, r.lod.join('/'), `want ${r.want.join('/')}`, `${r.kb} KB`);
console.log('models', Object.keys(report).length, 'total KB', Object.values(report).reduce((s, r) => s + r.kb, 0));
