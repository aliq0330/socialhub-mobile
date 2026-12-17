/**
 * The garment's own picture layout (`engine/atlas.ts`), the way back to the file's space (`restPositions`, `turnedFaces`) and the
 * "straight edges" cut line that leaves a stitched band next to an opening (`cutLine`).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { makeAtlas } from '../src/engine/atlas.ts';
import { CUT_DEPTH, cutLine } from '../src/engine/fit.ts';
import { fromRender, type Mesh } from '../src/engine/mesh.ts';
import { restPositions, turnedFaces } from '../src/engine/pipeline.ts';
import { simplifierReady, simplifyMesh } from '../src/engine/simplify.ts';

/** A closed, bumpy, stretched sphere (every direction of the surface, creases where the bumps are sharp). */
function blob(n: number): Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= n; j += 1) for (let i = 0; i <= 2 * n; i += 1) {
    const th = (j / n) * Math.PI, ph = (i / (2 * n)) * 2 * Math.PI;
    const r = 1 + 0.15 * Math.sin(5 * ph) * Math.sin(3 * th) ** 2;
    pos.push(1.6 * r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), 0.7 * r * Math.sin(th) * Math.sin(ph));
  }
  for (let j = 0; j < n; j += 1) for (let i = 0; i < 2 * n; i += 1) {
    const a = j * (2 * n + 1) + i, b = a + 1, c = a + 2 * n + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return fromRender(pos, null, idx, 1e-9);
}

test('the atlas: every triangle in the picture, none turned over, none sharing a texel, one scale everywhere', () => {
  const m = blob(40);
  const a = makeAtlas(m);
  const nt = m.faces.length / 3;
  assert.equal(a.uv.length, nt * 6);
  assert.equal(a.chart.length, nt);
  assert.ok(a.charts >= 2 && a.charts < nt / 10, `charts ${a.charts}`);
  assert.ok(a.fill > 0.45 && a.fill <= 1, `fill ${a.fill}`);
  for (const x of a.uv) assert.ok(x >= 0 && x <= 1);
  // every triangle has a positive area in the picture; picture area per surface area is about the same everywhere
  const ratio: number[] = [];
  let sign = 0;
  for (let t = 0; t < nt; t += 1) {
    const u = a.uv;
    const area2 = (u[t * 6 + 2]! - u[t * 6]!) * (u[t * 6 + 5]! - u[t * 6 + 1]!) - (u[t * 6 + 4]! - u[t * 6]!) * (u[t * 6 + 3]! - u[t * 6 + 1]!);
    const s = Math.sign(area2);
    if (!sign) sign = s;
    assert.equal(s, sign, `triangle ${t} turned over in the picture`);
    const p = m.pos, f = m.faces;
    const A = f[t * 3]! * 3, B = f[t * 3 + 1]! * 3, C = f[t * 3 + 2]! * 3;
    const ex = p[B]! - p[A]!, ey = p[B + 1]! - p[A + 1]!, ez = p[B + 2]! - p[A + 2]!;
    const gx = p[C]! - p[A]!, gy = p[C + 1]! - p[A + 1]!, gz = p[C + 2]! - p[A + 2]!;
    const surf = Math.hypot(ey * gz - ez * gy, ez * gx - ex * gz, ex * gy - ey * gx);
    ratio.push(Math.abs(area2) / surf);
  }
  ratio.sort((x, y) => x - y);
  const med = ratio[ratio.length >> 1]!;
  assert.ok(ratio[Math.floor(ratio.length * 0.05)]! > med * 0.5, `p5 ${ratio[Math.floor(ratio.length * 0.05)]! / med}`);
  // no texel is covered by two triangles of different places (texel centres, 512 px)
  const S = 512;
  const owner = new Int32Array(S * S).fill(-1);
  let shared = 0, covered = 0;
  for (let t = 0; t < nt; t += 1) {
    const u = a.uv;
    const ax = u[t * 6]! * S, ay = u[t * 6 + 1]! * S, bx = u[t * 6 + 2]! * S, by = u[t * 6 + 3]! * S, cx = u[t * 6 + 4]! * S, cy = u[t * 6 + 5]! * S;
    const den = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    for (let j = Math.floor(Math.min(ay, by, cy)); j <= Math.ceil(Math.max(ay, by, cy)); j += 1) {
      for (let i = Math.floor(Math.min(ax, bx, cx)); i <= Math.ceil(Math.max(ax, bx, cx)); i += 1) {
        if (i < 0 || j < 0 || i >= S || j >= S) continue;
        const px = i + 0.5, py = j + 0.5;
        const w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / den, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / den;
        if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue;
        const k = j * S + i;
        if (owner[k]! >= 0 && a.chart[owner[k]!] !== a.chart[t]) shared += 1;
        else if (owner[k]! < 0) covered += 1;
        owner[k] = t;
      }
    }
  }
  assert.equal(shared, 0, `${shared} texels shared between charts`);
  assert.ok(covered > S * S * 0.3, `covered ${covered}`);
});

test('rest positions: the garment vertices go back to the file, the ones made later between their neighbours', async () => {
  await simplifierReady;
  const src = blob(30);
  // "placed": the file moved and scaled; the garment: a reduced copy of the placed one with one extra vertex
  const placed: Mesh = { ...src, pos: src.pos.map((x, i) => (i % 3 === 1 ? x * 0.5 + 1 : x * 0.4 - 0.2)) };
  const m = simplifyMesh(placed, 600);
  const rest = restPositions(placed, src.pos, m);
  const nv = m.pos.length / 3;
  for (let v = 0; v < nv; v += 1) {
    const x = m.pos[v * 3]!, y = m.pos[v * 3 + 1]!, z = m.pos[v * 3 + 2]!;
    assert.ok(Math.abs(rest[v * 3]! - (x + 0.2) / 0.4) < 1e-5 && Math.abs(rest[v * 3 + 1]! - (y - 1) / 0.5) < 1e-5 && Math.abs(rest[v * 3 + 2]! - (z + 0.2) / 0.4) < 1e-5);
  }
  // a vertex the file does not have (a filled hole's middle) lands between its neighbours
  const extra: Mesh = { pos: Float64Array.from([...m.pos, 9, 9, 9]), faces: Uint32Array.from([...m.faces, m.faces[0]!, m.faces[1]!, nv]), uv: null };
  const r2 = restPositions(placed, src.pos, extra);
  const a = m.faces[0]!, b = m.faces[1]!;
  for (let k = 0; k < 3; k += 1) assert.ok(Math.abs(r2[nv * 3 + k]! - (rest[a * 3 + k]! + rest[b * 3 + k]!) / 2) < 1e-9);
  // turned parts by position too
  const flags = new Uint8Array(placed.pos.length / 3);
  for (let v = 0; v < flags.length; v += 1) flags[v] = placed.pos[v * 3]! > -0.2 ? 1 : 0;
  const tf = turnedFaces(placed, flags, m);
  for (let t = 0; t < tf.length; t += 1) {
    const xs = [0, 1, 2].map((k) => m.pos[m.faces[t * 3 + k]! * 3]!);
    if (xs.every((x) => x > -0.15)) assert.equal(tf[t], 1);
    if (xs.every((x) => x < -0.25)) assert.equal(tf[t], 0);
  }
});

test('straight edges: the cut line takes the teeth, not the band next to the edge, even past deep notches', () => {
  // a rim of 200 points: 3 mm teeth everywhere, and every 25 points a notch 3 points wide reaching 30 mm into the cloth
  const seq = Array.from({ length: 200 }, (_, i) => (i % 2 ? 0.003 : 0) - (i % 25 < 3 ? 0.03 : 0));
  const line = cutLine(seq);
  assert.equal(line.length, seq.length);
  for (let i = 0; i < seq.length; i += 1) {
    // never deeper than CUT_DEPTH under the rim's middle (here 0: the running median of teeth and tips); the notches' 30 mm
    // would have taken the whole band
    assert.ok(line[i]! >= -CUT_DEPTH - 1e-9, `point ${i}: ${line[i]}`);
    // and under the teeth's tips (they go)
    assert.ok(line[i]! < 0.003);
  }
  // a plain ragged rim is cut just inside its lowest points
  const plain = Array.from({ length: 120 }, (_, i) => (i % 2 ? 0.004 : 0));
  for (const x of cutLine(plain)) assert.ok(Math.abs(x + 0.003) < 1e-9, `${x}`);
});
