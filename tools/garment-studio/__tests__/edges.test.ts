/**
 * The garment's openings: the cloth turning under at an opening is taken off (`trimTurn`), the cloth's thickness is measured in
 * the file (`clothThickness`), and the edge is rolled round by that thickness within the room left under the triangle limit
 * (`thickenEdges`).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadBody } from '../src/engine/body.ts';
import { clothThickness, EDGE_ROWS, thickenEdges } from '../src/engine/edges.ts';
import { GlbWriter, readSourceMesh } from '../src/engine/glb.ts';
import { trimTurn } from '../src/engine/layers.ts';
import { rims, vertexNormals, type Mesh } from '../src/engine/mesh.ts';
import { defaultParams, LIMITS } from '../src/engine/params.ts';
import { FitJob, prepareSource } from '../src/engine/pipeline.ts';
import { simplifierReady } from '../src/engine/simplify.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const body = loadBody('male', new Uint8Array(readFileSync(join(root, 'assets', 'avatars', 'male.glb'))));

const N = 48;

/** An open tube through the given rings (radius, height), round the vertical axis at (cx, cz); its faces look away from the axis
 * while the rings go down. With `uv`, a picture: u round the tube, v down the ring list. */
function rings(list: ReadonlyArray<readonly [number, number]>, cx = 0, cz = 0, uv = false): Mesh {
  const pos: number[] = [];
  const faces: number[] = [];
  const uvs: number[] = [];
  list.forEach(([r, y]) => {
    for (let i = 0; i < N; i += 1) {
      const a = (i / N) * 2 * Math.PI;
      pos.push(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r);
    }
  });
  const at = (j: number, i: number): [number, number] => [i / N, j / (list.length - 1)];
  for (let j = 0; j + 1 < list.length; j += 1) {
    for (let i = 0; i < N; i += 1) {
      const i1 = (i + 1) % N;
      const a = j * N + i, b = j * N + i1, c = a + N, d = b + N;
      faces.push(a, c, b, b, c, d);
      // the picture goes on past the seam (u from 1 - 1/N to 1), so no triangle spans the whole picture
      const ub = i + 1;
      uvs.push(...at(j, i), ...at(j + 1, i), ...at(j, ub), ...at(j, ub), ...at(j + 1, i), ...at(j + 1, ub));
    }
  }
  return { pos: Float64Array.from(pos), faces: Uint32Array.from(faces), uv: uv ? Float32Array.from(uvs) : null };
}

/** How far the vertex is from the tube's axis. */
const radius = (m: Mesh, v: number, cx = 0, cz = 0): number => Math.hypot(m.pos[v * 3]! - cx, m.pos[v * 3 + 2]! - cz);

/** The outer side of a hem: the wall down to the hem, the fold's crest just below it, and the cloth turned up inside it. */
function hemmed(): Mesh {
  const wall: Array<readonly [number, number]> = [];
  for (let y = 0.3; y > 0.0001; y -= 0.004) wall.push([0.15, y]);
  wall.push([0.15, 0], [0.1475, -0.002], [0.145, 0], [0.145, 0.004], [0.145, 0.008]);
  return rings(wall);
}

test('the tube the tests build faces outwards', () => {
  const m = hemmed();
  const vn = vertexNormals(m);
  const v = 20 * N;
  assert.ok(vn[v * 3]! * m.pos[v * 3]! + vn[v * 3 + 2]! * m.pos[v * 3 + 2]! > 0, 'the wall\'s normals point away from the axis');
});

test('the turn under a hem goes and the edge runs along the crest; an opening with no turn keeps every triangle', () => {
  const m = hemmed();
  const top = rims(m).find((r) => m.pos[r.verts[0]! * 3 + 1]! > 0.29)!;
  const { mesh, trimmed } = trimTurn(m);
  assert.ok(trimmed >= N * 4, `the turned-up rows go (${trimmed} triangles)`);
  const used = new Set(mesh.faces);
  for (const v of used) {
    const y = mesh.pos[v * 3 + 1]!;
    assert.ok(!(radius(mesh, v) < 0.146 && y > -0.001), `no vertex of the turned-up cloth is left (r ${radius(mesh, v).toFixed(4)}, y ${y.toFixed(4)})`);
  }
  // the lowest rim is the crest or the wall's last row, and the top opening is all there
  const low = rims(mesh).filter((r) => r.perimeter > 0.5).map((r) => Math.min(...r.verts.map((v) => mesh.pos[v * 3 + 1]!)));
  assert.ok(Math.min(...low) <= 0 && Math.min(...low) >= -0.0021, `the hem's edge sits at the fold (${Math.min(...low)})`);
  for (const v of top.verts) assert.ok(used.has(v), 'the top opening is untouched');
  // a plain tube: nothing to trim
  const plain = rings([[0.15, 0.3], [0.15, 0.2], [0.15, 0.1], [0.15, 0]]);
  assert.equal(trimTurn(plain).trimmed, 0);
});

test('the cloth\'s thickness is read from the outer side to the inner side next to the openings; one sheet has none', () => {
  const steps: number[] = [];
  for (let y = 0.3; y > -0.0001; y -= 0.004) steps.push(y);
  const outer = rings(steps.map((y) => [0.15, y] as const));
  const inner = rings(steps.map((y) => [0.145, y] as const));
  const full: Mesh = {
    pos: Float64Array.from([...outer.pos, ...inner.pos]),
    faces: Uint32Array.from([...outer.faces, ...Array.from(inner.faces, (v) => v + outer.pos.length / 3)]),
    uv: null,
  };
  const t = clothThickness(full, outer);
  assert.ok(t !== null && Math.abs(t - 0.005) < 0.0005, `5 mm measured (${t})`);
  assert.equal(clothThickness(outer, outer), null);
});

test('the edges roll round by the thickness, with as many rows as the room allows, and share their corners', () => {
  // far from the body: the roll keeps the whole thickness
  const cx = 2, T = 0.004;
  const steps: number[] = [];
  for (let y = 0.3; y > -0.0001; y -= 0.01) steps.push(y);
  const m = rings(steps.map((y) => [0.15, y] as const), cx, 0, true);
  const edges = N * 2;
  const full = thickenEdges(m, T, body);
  assert.equal(full.rows, EDGE_ROWS);
  assert.equal(full.edges, edges);
  assert.equal(full.added, EDGE_ROWS * 2 * edges);
  assert.equal(full.mesh.faces.length / 3, m.faces.length / 3 + full.added);
  assert.equal(full.mesh.pos.length / 3, m.pos.length / 3 + EDGE_ROWS * edges, 'one vertex per row at each edge vertex');
  // the last row is the roll's inner side: the thickness in from the edge, at the edge's height
  const nv = m.pos.length / 3;
  for (let k = 0; k < edges; k += 1) {
    const v = nv + k * EDGE_ROWS + EDGE_ROWS - 1;
    assert.ok(Math.abs(radius(full.mesh, v, cx) - (0.15 - T)) < 0.0004, `inner side ${radius(full.mesh, v, cx)}`);
    const y = full.mesh.pos[v * 3 + 1]!;
    assert.ok(Math.abs(y) < 0.0005 || Math.abs(y - 0.3) < 0.0005, `at the edge's height (${y})`);
  }
  // the strip's picture: each row vertex has one picture point wherever its triangles meet (the file shares the vertex)
  const seen = new Map<number, string>();
  const F = full.mesh.faces, uv = full.mesh.uv!;
  for (let c = m.faces.length; c < F.length; c += 1) {
    const v = F[c]!;
    if (v < nv) continue;
    // the picture goes on past the seam: its two ends differ by a whole turn in u
    const key = `${(((uv[c * 2]! % 1) + 1) % 1).toFixed(4)}:${uv[c * 2 + 1]!.toFixed(4)}`;
    const was = seen.get(v);
    if (was === undefined) seen.set(v, key);
    else assert.equal(key, was, `row vertex ${v} has one picture point`);
  }
  // less room: fewer rows; no room for one row: no strip at all
  const two = thickenEdges(m, T, body, edges * 2 * 2 + 1);
  assert.equal(two.rows, 2);
  assert.equal(two.added, 2 * 2 * edges);
  const none = thickenEdges(m, T, body, edges * 2 - 1);
  assert.equal(none.rows, 0);
  assert.equal(none.added, 0);
  assert.equal(none.mesh, m);
});

/** A two-layer tube round the torso (10 mm thick), as a file. */
function tubeTop(): Uint8Array {
  const pos: number[] = [];
  const idx: number[] = [];
  const n = 40, R = 24;
  for (const r of [0.2, 0.19]) {
    const o = pos.length / 3;
    for (let j = 0; j <= R; j += 1) for (let i = 0; i < n; i += 1) {
      const a = (i / n) * 2 * Math.PI;
      pos.push(Math.sin(a) * r, 0.95 + (0.55 * j) / R, Math.cos(a) * r * 0.7);
    }
    for (let j = 0; j < R; j += 1) for (let i = 0; i < n; i += 1) {
      const a = o + j * n + i, b = o + j * n + ((i + 1) % n), c = a + n, d = b + n;
      if (r === 0.2) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const w = new GlbWriter();
  const POSITION = w.accessor(Float32Array.from(pos), 5126, 'VEC3', 34962, true);
  const indices = w.accessor(Uint32Array.from(idx), 5125, 'SCALAR', 34963);
  return w.glb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION }, indices }] }] });
}

test('a fitted top: the thick edges stay under the triangle limit and out of the body, and fewer rows when the budget is full', async () => {
  await simplifierReady;
  const job = new FitJob(prepareSource(readSourceMesh(tubeTop())).mesh, body, 'top');
  const flat = job.run({ ...defaultParams('top'), thickEdges: false });
  const thick = job.run({ ...defaultParams('top'), thickEdges: true });
  const note = thick.report.notes.find((x) => x.startsWith('thick edges:') && x.includes('row'));
  assert.ok(note, `a note on the edges (${thick.report.notes.join(' | ')})`);
  assert.ok(thick.report.triangles > flat.report.triangles, 'the strips are added');
  assert.ok(thick.report.triangles <= LIMITS.maxTriangles, `${thick.report.triangles} triangles`);
  assert.equal(thick.report.inside, 0, 'no vertex inside the body');
  // the whole budget used: whatever rows fit, never over the limit
  const full = job.run({ ...defaultParams('top'), triangles: LIMITS.maxTriangles, thickEdges: true });
  assert.ok(full.report.triangles <= LIMITS.maxTriangles, `${full.report.triangles} triangles at the full budget`);
});
