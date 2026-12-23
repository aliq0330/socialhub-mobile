import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as E from '../../engine/edit.ts';
import { areaOf } from '../../engine/geom.ts';
import { normalizeDoc } from '../../engine/normalize.ts';
import { OPENINGS } from '../../engine/openings.ts';
import type { HomeDoc, Pt } from '../../engine/types.ts';
import { buildHome, type Building } from '../building.ts';
import { tessellate } from '../polygon.ts';

const W: E.WallStyle = { t: 0.2, h: 0, k: 'wall', fa: { s: 'paint', c: '#ffffff' }, fb: { s: 'brick', c: '#ffffff' } };
const F = { s: 'oak', c: '#ffffff' };
const size = (t: readonly (readonly [Pt, Pt, Pt])[]) => t.reduce((s, q) => s + Math.abs(areaOf(q)), 0);
const near = (a: number, b: number, e = 1e-3) => assert.ok(Math.abs(a - b) < e, `${a} ~ ${b}`);

test('floors keep their exact area, with corners, slants and holes', () => {
  const L: Pt[] = [[0, 0], [6, 0], [6, 3], [2.3, 3], [2.3, 5], [0, 5]];
  near(size(tessellate(L, [], 0.5)), Math.abs(areaOf(L)));
  const T: Pt[] = [[0, 0], [4, 1], [3, 5], [0.4, 3.3]];
  near(size(tessellate(T, [], 0.7)), Math.abs(areaOf(T)));
  near(size(tessellate(L, [[[1, 1], [2, 1], [2, 2.6], [1, 2.6]]], 0.5)), Math.abs(areaOf(L)) - 1.6);
  near(size(tessellate([[0, 0], [2, 0], [2, 2], [0, 2]], [[[-1, -1], [1, -1], [1, 3], [-1, 3]]], 0.5)), 2);
});

function healthy(b: Building): void {
  for (const c of b.chunks) {
    const m = c.mesh;
    const n = m.position.length / 3;
    assert.equal(m.normal.length, n * 4);
    assert.equal(m.uv.length, n * 2);
    assert.equal(m.part.length, n * 4);
    for (const v of m.position) assert.ok(Number.isFinite(v));
    for (const v of m.uv) assert.ok(Number.isFinite(v));
    for (const i of m.index) assert.ok(i < n);
    for (let i = 0; i < n; i++) {
      assert.ok(m.part[i * 4]! < b.finishes.length);
      assert.ok(m.part[i * 4 + 2]! <= b.cuts.length);
      assert.ok(m.part[i * 4 + 3]! <= b.leaves.length);
      const L = Math.hypot(m.normal[i * 4]!, m.normal[i * 4 + 1]!, m.normal[i * 4 + 2]!);
      assert.ok(L > 124 && L < 130, `normal ${L}`);
    }
    // every triangle looks the way its normals say
    for (let t = 0; t < m.index.length; t += 3) {
      const [a, q, r] = [m.index[t]! * 3, m.index[t + 1]! * 3, m.index[t + 2]! * 3];
      const p = m.position;
      const u = [p[q]! - p[a]!, p[q + 1]! - p[a + 1]!, p[q + 2]! - p[a + 2]!] as const;
      const v = [p[r]! - p[a]!, p[r + 1]! - p[a + 1]!, p[r + 2]! - p[a + 2]!] as const;
      const k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
      const i = m.index[t]! * 4;
      assert.ok(k[0] * m.normal[i]! + k[1] * m.normal[i + 1]! + k[2] * m.normal[i + 2]! > -1e-3, `${c.kind} triangle ${t}`);
    }
  }
}

function villa(): HomeDoc {
  let d = normalizeDoc({ v: 1, plot: { w: 30, d: 30 }, levels: [3, 2.8], base: 0.3, shell: { over: 0.4, rim: 0.2 } })!;
  d = E.addRoom(d, 0, { x0: -5, z0: -4, x1: 5, z1: 4 }, 'living', W);
  d = E.addRoom(d, 0, { x0: 5, z0: -4, x1: 9, z1: 1 }, 'kitchen', W);
  d = E.addRoom(d, 1, { x0: -5, z0: -4, x1: 1, z1: 5 }, 'bedroom', W);
  d = E.addStair(d, 0, -4, 0).doc;
  d = E.addArea(d, 1, 'terrace', [[1.1, -3], [4, -3], [4, 3], [1.1, 3]], F).doc;
  d = E.addArea(d, 0, 'pool', [[-6, 7], [2, 7], [2, 11], [-6, 11]], { s: 'mosaic', c: '#9fd6dd' }).doc;
  d = E.addArea(d, 0, 'terrace', [[-7, 4.1], [6, 4.1], [6, 12], [-7, 12]], F).doc;
  d = E.addWall(d, 0, [-13, -13], [13, -13], { ...W, k: 'hedge', h: 1.5, t: 0.6 });
  d = E.addWall(d, 0, [-13, -13], [-13, 13], { ...W, k: 'fence', h: 1.5, t: 0.1 });
  d = E.addWall(d, 0, [10, 5], [13, 8], { ...W, k: 'rail', h: 1, t: 0.05 });
  return d;
}

test('a whole villa: sound meshes for every opening, roof, stair and garden part', () => {
  let d = villa();
  healthy(buildHome(d));
  const front = d.walls.find((w) => w.l === 0 && w.az === 4 && w.bz === 4)!;
  for (const [k, o] of Object.entries(OPENINGS)) {
    const r = E.addOpening(d, front.id, k, 5, F);
    assert.ok(r.id, k);
    for (const flip of [0, 3]) {
      const b = buildHome(E.setOpening(r.doc, r.id!, { flip }));
      healthy(b);
      assert.equal(b.leaves.length > 0, o.motion !== 'none', k);
    }
  }
  for (const k of ['gable', 'hip', 'shed', 'pyramid'] as const) {
    d = E.autoRoof(villa(), k, { s: 'clayroof', c: '#ffffff' });
    const b = buildHome(d);
    healthy(b);
    assert.ok(b.chunks.some((c) => c.kind === 'roof'));
  }
  const kinds = new Set(buildHome(villa()).chunks.map((c) => c.kind));
  for (const k of ['inside', 'cover', 'glass', 'ground', 'water'] as const) assert.ok(kinds.has(k), k);
});

test('a window leaves a hole of its own size in both faces of the wall', () => {
  const d = E.addRoom(normalizeDoc({ v: 1, plot: { w: 20, d: 20 }, levels: [3] })!, 0, { x0: 0, z0: 0, x1: 6, z1: 4 }, 'living', W);
  const w = d.walls[0]!;
  const face = (doc: HomeDoc, row: string) => {
    const b = buildHome(doc);
    const m = b.chunks.find((c) => c.kind === 'inside')!.mesh;
    const mat = b.finishes.findIndex((f) => f.s === row);
    let a = 0;
    for (let t = 0; t < m.index.length; t += 3) {
      if (m.part[m.index[t]! * 4] !== mat || Math.abs(m.normal[m.index[t]! * 4 + 1]!) > 5) continue;
      const p = [0, 1, 2].map((k) => m.index[t + k]! * 3);
      const at = (i: number, o: number) => m.position[p[i]! + o]!;
      const u = [at(1, 0) - at(0, 0), at(1, 1) - at(0, 1), at(1, 2) - at(0, 2)] as const;
      const v = [at(2, 0) - at(0, 0), at(2, 1) - at(0, 1), at(2, 2) - at(0, 2)] as const;
      a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    }
    return a;
  };
  const r = E.addOpening(d, w.id, 'panorama', 3, { s: 'blackmetal', c: '#111111' });
  const o = r.doc.openings[0]!;
  near(face(d, 'brick') - face(r.doc, 'brick'), o.sw * o.sh, 0.01);
  near(face(d, 'brick'), 2 * (6.2 + 4.2) * 3, 0.01);
});
