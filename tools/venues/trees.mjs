#!/usr/bin/env node
/**
 * Trees for the venues, grown with ez-tree (MIT, github.com/dgreenheck/ez-tree): node tools/venues/trees.mjs <models.json> <work dir> <unpacked ez-tree package>
 * Writes the same intermediate files as convert.py; the leaves are lit from the crown's middle outwards (soft, round crowns) and darker inside.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { writeNpz } from './glb.mjs';

const [, , CFG, WORK, PKG] = process.argv;
const dummy = () => ({ addEventListener() {}, removeEventListener() {}, style: {} });
globalThis.document = { createElementNS: dummy, createElement: dummy };
const { Tree } = await import(pathToFileURL(path.join(PKG, 'build/ez-tree.es.js')).href);

for (const [id, s] of Object.entries(JSON.parse(fs.readFileSync(CFG, 'utf8')))) {
  if (s.src !== 'tree') continue;
  const tree = new Tree();
  tree.loadPreset(s.preset);
  tree.options.seed = s.seed;
  tree.options.leaves.size *= s.size ?? 1;
  tree.generate();
  const parts = [tree.branchesMesh.geometry, tree.leavesMesh.geometry].map((g) => ({ p: g.attributes.position.array, n: g.attributes.normal.array, uv: g.attributes.uv.array, i: g.index.array }));
  let lo = Infinity;
  let hi = -Infinity;
  for (const g of parts) for (let i = 1; i < g.p.length; i += 3) (lo = Math.min(lo, g.p[i])), (hi = Math.max(hi, g.p[i]));
  lo = 0;
  const k = s.h / (hi - lo);
  // the crown: middle and size, from the leaves
  const L = parts[1].p;
  const c = [0, 0, 0];
  for (let i = 0; i < L.length; i++) c[i % 3] += (L[i] * k) / (L.length / 3);
  const r = [0, 0, 0];
  for (let i = 0; i < L.length; i++) r[i % 3] = Math.max(r[i % 3], Math.abs(L[i] * k - c[i % 3]));
  const n = parts.reduce((a, g) => a + g.p.length / 3, 0);
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const U = new Float32Array(n * 2);
  const V = new Float32Array(n * 3);
  const T = [];
  const K = [];
  let v = 0;
  parts.forEach((g, gi) => {
    for (let t = 0; t < g.i.length; t++) T.push(g.i[t] + v);
    for (let t = 0; t < g.i.length / 3; t++) K.push(gi);
    for (let i = 0; i < g.p.length / 3; i++, v++) {
      const p = [0, 1, 2].map((a) => g.p[i * 3 + a] * k);
      P.set(p, v * 3);
      const d = [0, 1, 2].map((a) => (p[a] - c[a]) / r[a]);
      const len = Math.hypot(...d) || 1;
      if (gi === 1) {
        const q = [d[0] / len, d[1] / len + 0.25, d[2] / len].map((x, a) => x * 0.85 + g.n[i * 3 + a] * 0.15);
        const m = Math.hypot(...q);
        N.set(q.map((x) => x / m), v * 3);
      } else N.set([g.n[i * 3], g.n[i * 3 + 1], g.n[i * 3 + 2]], v * 3);
      const shade = Math.min(1, 0.3 + 0.75 * Math.max(0, len) ** 1.4 + 0.12 * Math.max(0, d[1]));
      V.set([0, 0, gi === 1 ? shade : p[1] < c[1] - r[1] * 0.8 ? 0.9 : 0.6], v * 3);
      // picture: bark on the left half, the twig with leaves on the right half
      const u = g.uv[i * 2];
      const w = 1 - g.uv[i * 2 + 1];
      U.set(gi === 0 ? [0.004 + u * 0.492, 0.01 + w * 0.98] : [0.504 + u * 0.492, 0.004 + w * 0.992], v * 2);
    }
  });
  writeNpz(path.join(WORK, `${id}.npz`), { p: P, n: N, uv: U, v: V, t: Uint32Array.from(T), k: Int32Array.from(K) });
  const size = [0, 1, 2].map((a) => {
    let x0 = Infinity;
    let x1 = -Infinity;
    for (let i = a; i < P.length; i += 3) (x0 = Math.min(x0, P[i])), (x1 = Math.max(x1, P[i]));
    return +(x1 - x0).toFixed(3);
  });
  fs.writeFileSync(path.join(WORK, `${id}.json`), JSON.stringify({ tris: K.length, size, rough: 0.8, cut: true, nr: true, mats: [], tree: { bark: tree.options.bark.type, leaf: tree.options.leaves.type, tint: s.leaf, bloom: !!s.bloom } }));
  console.log(id, K.length, size.join('x'), tree.options.bark.type, tree.options.leaves.type);
}
