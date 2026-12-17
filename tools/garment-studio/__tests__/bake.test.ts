/**
 * The file's fine geometry written into the normal map (`engine/bake.ts`). The surfaces are made here: a patch with a ridge whose
 * slopes must tilt the map the right way, a shell with thickness, mirrored halves, a part the fit turns the right way out, and a
 * tube top with stitch grooves fitted to the real body.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { blendNormals, encodeDetail, flipGreen, sampleDetail, scaleDetail } from '../src/engine/bake.ts';
import { loadBody } from '../src/engine/body.ts';
import { fromRender, type Mesh } from '../src/engine/mesh.ts';
import { defaultParams } from '../src/engine/params.ts';
import { FitJob, prepareSource } from '../src/engine/pipeline.ts';
import { mirror } from '../src/engine/place.ts';
import { simplifierReady, simplifyMesh } from '../src/engine/simplify.ts';

const here = dirname(fileURLToPath(import.meta.url));
const avatars = join(here, '..', '..', '..', 'assets', 'avatars');

/**
 * A square patch (side L, in the file's units), UV (u, v) = (x, y) / L squeezed into [0.1, 0.9], height `h(x, y)` along z, facing
 * +z (or -z with `flip`, the winding and the corner UVs turned together, the way the fit turns a part).
 */
function patch(n: number, h: (x: number, y: number) => number, o: { flip?: boolean; dz?: number } = {}): Mesh {
  const L = 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= n; j += 1) for (let i = 0; i <= n; i += 1) {
    const x = (i / n) * L, y = (j / n) * L;
    pos.push(x, y, h(x, y) + (o.dz ?? 0));
    uv.push(0.1 + 0.8 * (x / L), 0.1 + 0.8 * (y / L));
  }
  for (let j = 0; j < n; j += 1) for (let i = 0; i < n; i += 1) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    if (o.flip) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  }
  return fromRender(pos, uv, idx, 1e-9);
}

function join2(a: Mesh, b: Mesh): Mesh {
  const nv = a.pos.length / 3;
  const faces = new Uint32Array(a.faces.length + b.faces.length);
  faces.set(a.faces);
  faces.set(b.faces.map((v) => v + nv), a.faces.length);
  const pos = new Float64Array(a.pos.length + b.pos.length);
  pos.set(a.pos);
  pos.set(b.pos, a.pos.length);
  const uv = new Float32Array(a.uv!.length + b.uv!.length);
  uv.set(a.uv!);
  uv.set(b.uv!, a.uv!.length);
  return { pos, faces, uv };
}

// a ridge across x at x = 0.5 (slopes tilt along u) and one across y at y = 0.3 (slopes tilt along v), 4 mm high, 2 cm wide
const ridges = (x: number, y: number) => 0.004 * Math.exp(-(((x - 0.5) / 0.02) ** 2)) + 0.004 * Math.exp(-(((y - 0.3) / 0.02) ** 2));
const S = 256;
/** decoded x, y, z of the texel at the patch point (x, y) */
function at(px: Uint8ClampedArray, x: number, y: number): [number, number, number] {
  const i = Math.floor((0.1 + 0.8 * x) * S), j = Math.floor((0.1 + 0.8 * y) * S);
  const o = (j * S + i) * 4;
  return [(px[o]! / 255) * 2 - 1, (px[o + 1]! / 255) * 2 - 1, (px[o + 2]! / 255) * 2 - 1];
}

test('a ridge tilts the map down its slopes, along u and along v; a flat file gives a flat map', () => {
  const hi = patch(300, ridges);
  const ref = patch(12, () => 0);
  const b = encodeDetail(sampleDetail(hi, S), ref, null);
  assert.ok(b.texels > 0.6 * S * S * 0.64 * 0.9, `texels ${b.texels}`);
  // the surface rises towards the ridge: below it the normal leans back (- along u), past it forwards
  const before = at(b.pixels, 0.485, 0.7), after = at(b.pixels, 0.515, 0.7);
  assert.ok(before[0] < -0.15 && after[0] > 0.15, `u slopes ${before[0].toFixed(2)} ${after[0].toFixed(2)}`);
  assert.ok(Math.abs(before[1]) < 0.05 && Math.abs(after[1]) < 0.05);
  const below = at(b.pixels, 0.7, 0.285), above = at(b.pixels, 0.7, 0.315);
  assert.ok(below[1] < -0.15 && above[1] > 0.15, `v slopes ${below[1].toFixed(2)} ${above[1].toFixed(2)}`);
  // away from the ridges: flat
  const calm = at(b.pixels, 0.25, 0.7);
  assert.ok(Math.abs(calm[0]) < 0.03 && Math.abs(calm[1]) < 0.03 && calm[2] > 0.99);
  assert.ok(b.detailShare > 0.02 && b.detailShare < 0.5, `share ${b.detailShare}`);
  // outside the island, past the grown edge: flat
  assert.deepEqual([...b.pixels.subarray(0, 4)], [128, 128, 255, 255]);

  const flat = encodeDetail(sampleDetail(patch(100, () => 0), S), ref, null);
  assert.equal(flat.detailShare, 0);
  assert.ok(flat.meanTiltDeg < 0.5);
});

test('a shell with thickness (the inner copy shares the UVs) reads the outer side the garment keeps', () => {
  const single = encodeDetail(sampleDetail(patch(300, ridges), S), patch(12, () => 0), null).pixels;
  // inner shell 2 mm behind, turned: the same picture area with the other sign
  const hi = join2(patch(300, ridges), patch(300, ridges, { flip: true, dz: -0.002 }));
  const ref = join2(patch(12, () => 0), patch(12, () => 0, { flip: true, dz: -0.002 }));
  const outerOnly = patch(12, () => 0);
  const b = encodeDetail(sampleDetail(hi, S), ref, outerOnly);
  assert.equal(b.conflicts, 0);
  assert.equal(b.turned, 0);
  let diff = 0;
  for (let o = 0; o < single.length; o += 4) diff = Math.max(diff, Math.abs(single[o]! - b.pixels[o]!), Math.abs(single[o + 1]! - b.pixels[o + 1]!));
  assert.ok(diff <= 2, `max difference ${diff}`);
});

test('a part the fit turned the right way out keeps its ridges (the detail turns with it)', () => {
  const single = encodeDetail(sampleDetail(patch(300, ridges), S), patch(12, () => 0), null);
  // the file faces the body: hi and the reduced copy both turned; the garment (orient) is the right way round again
  const b = encodeDetail(sampleDetail(patch(300, ridges, { flip: true }), S), patch(12, () => 0, { flip: true }), patch(12, () => 0));
  assert.ok(b.turned > 0);
  let diff = 0;
  for (let o = 0; o < single.pixels.length; o += 4) diff = Math.max(diff, Math.abs(single.pixels[o]! - b.pixels[o]!), Math.abs(single.pixels[o + 1]! - b.pixels[o + 1]!));
  assert.ok(diff <= 2, `max difference ${diff}`);
});

test('mirrored halves sharing the picture get the same map (no turn)', () => {
  const single = encodeDetail(sampleDetail(patch(300, ridges), S), patch(12, () => 0), null).pixels;
  const half = patch(300, ridges);
  const hi = join2(half, mirror(half));
  const coarse = patch(12, () => 0);
  const ref = join2(coarse, mirror(coarse));
  const b = encodeDetail(sampleDetail(hi, S), ref, ref);
  assert.equal(b.turned, 0);
  assert.equal(b.conflicts, 0);
  let diff = 0;
  for (let o = 0; o < single.length; o += 4) diff = Math.max(diff, Math.abs(single[o]! - b.pixels[o]!), Math.abs(single[o + 1]! - b.pixels[o + 1]!));
  assert.ok(diff <= 2, `max difference ${diff}`);
});

test('overlapping UVs of different surfaces are skipped, not averaged into noise', () => {
  // two unrelated surfaces on the same picture area with the same sign, facing opposite ways (the second one mirrored in y)
  const a = patch(60, () => 0);
  const b = patch(60, () => 0, { dz: 0.5 });
  for (let i = 1; i < b.pos.length; i += 3) b.pos[i] = -b.pos[i]!;
  const r = encodeDetail(sampleDetail(join2(a, b), S), patch(12, () => 0), null);
  assert.ok(r.conflicts > S * S * 0.3, `conflicts ${r.conflicts}`);
  assert.equal(r.texels, 0);
  // skipped texels stay flat
  const c = at(r.pixels, 0.5, 0.5);
  assert.ok(Math.abs(c[0]) < 0.01 && Math.abs(c[1]) < 0.01);
});

test('strength, blending and the glTF green channel', () => {
  const px = encodeDetail(sampleDetail(patch(300, ridges), S), patch(12, () => 0), null).pixels;
  const off = scaleDetail(px, 0);
  for (let o = 0; o < off.length; o += 4) assert.ok(Math.abs(off[o]! - 128) <= 1 && Math.abs(off[o + 1]! - 128) <= 1 && off[o + 2]! >= 254);
  const strong = scaleDetail(px, 2);
  assert.ok(at(strong, 0.485, 0.7)[0] < at(px, 0.485, 0.7)[0] - 0.05, 'stronger tilt');
  const flat = new Uint8ClampedArray(px.length);
  for (let o = 0; o < flat.length; o += 4) flat.set([128, 128, 255, 255], o);
  const same = blendNormals(px, flat);
  for (let o = 0; o < px.length; o += 4) assert.ok(Math.abs(same[o]! - px[o]!) <= 2 && Math.abs(same[o + 1]! - px[o + 1]!) <= 2);
  const g = Uint8ClampedArray.from([10, 20, 30, 255]);
  assert.deepEqual([...flipGreen(g)], [10, 235, 30, 255]);
});

/** A single-surface tube top in centimetres with UVs (u around, v up), two stitch grooves above the hem and one under the neck; facing out, or in with `flip`. */
function stitchedTube(flip: boolean): { pos: Float32Array; uv: Float32Array; idx: Uint32Array } {
  const H0 = 95, H1 = 150, A = 17, B = 12, nu = 160, nv = 420;
  const groove = (y: number) => -0.12 * (Math.exp(-(((y - 97.5) / 0.18) ** 2)) + Math.exp(-(((y - 98.3) / 0.18) ** 2)) + Math.exp(-(((y - 148) / 0.18) ** 2)));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j += 1) for (let i = 0; i <= nu; i += 1) {
    const u = i / nu, v = j / nv;
    const y = H0 + (H1 - H0) * v;
    const s = 1 + 0.12 * Math.exp(-(((y - 135) / 10) ** 2));
    const r = groove(y);
    pos.push(Math.sin(u * 2 * Math.PI) * (A + r) * s, y, Math.cos(u * 2 * Math.PI) * (B + r) * s);
    uv.push(0.02 + 0.96 * u, 0.98 - 0.96 * v);
  }
  for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    // (b - a) runs round the body, (c - a) up: their cross product points out of the tube
    if (flip) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  }
  return { pos: Float32Array.from(pos), uv: Float32Array.from(uv), idx: Uint32Array.from(idx) };
}

test('a stitched top fitted to the body: the grooves reach the map, and a file facing inwards gives the same map', async () => {
  await simplifierReady;
  const body = loadBody('male', new Uint8Array(readFileSync(join(avatars, 'male.glb'))));
  const prm = { ...defaultParams('top'), drape: 0 };
  const maps: Uint8ClampedArray[] = [];
  for (const flip of [false, true]) {
    const src = stitchedTube(flip);
    const prepared = prepareSource({ ...src, image: null, normalImage: null, colour: [1, 1, 1] });
    assert.equal(prepared.full.faces.length / 3, 160 * 420 * 2);
    const job = new FitJob(prepared.mesh, body, 'top');
    const r = job.run(prm);
    assert.equal(r.uvMode, 'source');
    const orient = job.topologyMesh!;
    const b = encodeDetail(sampleDetail(prepared.full, 512), simplifyMesh(prepared.mesh, prm.triangles), orient);
    assert.ok(b.texels > 512 * 512 * 0.5, `texels ${b.texels}`);
    assert.ok(b.detailShare > 0.01, `share ${b.detailShare}`);
    if (flip) assert.ok(b.turned > b.texels * 0.5, `turned ${b.turned}`);
    else assert.equal(b.turned, 0);
    // the groove rows tilt; the smooth middle of the body does not
    const row = (y: number) => {
      const j = Math.floor((0.98 - 0.96 * ((y - 95) / 55)) * 512);
      let m = 0;
      for (let i = 20; i < 490; i += 1) m += Math.abs(b.pixels[(j * 512 + i) * 4 + 1]! - 128);
      return m / 470;
    };
    assert.ok(row(97.3) > 12, `groove row ${row(97.3)}`);
    assert.ok(row(120) < 4, `smooth row ${row(120)}`);
    maps.push(b.pixels);
  }
  let sum = 0, n = 0;
  for (let o = 0; o < maps[0]!.length; o += 4) if (maps[0]![o + 2]! < 250 || maps[1]![o + 2]! < 250) {
    sum += Math.abs(maps[0]![o + 1]! - maps[1]![o + 1]!);
    n += 1;
  }
  assert.ok(n > 0 && sum / n < 6, `mean difference ${(sum / Math.max(1, n)).toFixed(2)} over ${n} texels`);
});
