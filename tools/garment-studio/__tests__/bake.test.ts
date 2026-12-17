/**
 * The file's fine geometry written into the normal map (`engine/bake.ts`). The surfaces are made here: a patch with a ridge whose
 * slopes must tilt the map the right way, a shell with thickness, mirrored halves, a part the fit turns the right way out, and a
 * lined tube top with stitch grooves fitted to the real body (baked into the garment's own atlas).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { bakeAtlas, blendNormals, encodeDetail, flipGreen, sampleDetail, scaleDetail, type Picture } from '../src/engine/bake.ts';
import { makeAtlas } from '../src/engine/atlas.ts';
import { loadBody } from '../src/engine/body.ts';
import { fromRender, type Mesh } from '../src/engine/mesh.ts';
import { defaultParams } from '../src/engine/params.ts';
import { FitJob, prepareSource } from '../src/engine/pipeline.ts';
import { mirror } from '../src/engine/place.ts';
import { simplifierReady } from '../src/engine/simplify.ts';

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

/**
 * A tube top in centimetres, u round the body and v up, two stitch grooves above the hem and one under the neck; facing out, or
 * in with `flip`. Its UVs are the left half of the picture (with `inner`, a lining 4 mm inside, facing the body, on the right).
 */
function stitchedTube(flip: boolean, inner = false): { pos: Float32Array; uv: Float32Array; idx: Uint32Array } {
  const H0 = 95, H1 = 150, A = 17, B = 12, nu = 160, nv = 420;
  const groove = (y: number) => -0.12 * (Math.exp(-(((y - 97.5) / 0.18) ** 2)) + Math.exp(-(((y - 98.3) / 0.18) ** 2)) + Math.exp(-(((y - 148) / 0.18) ** 2)));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (const layer of inner ? [0, 1] : [0]) {
    const base = pos.length / 3;
    for (let j = 0; j <= nv; j += 1) for (let i = 0; i <= nu; i += 1) {
      const u = i / nu, v = j / nv;
      const y = H0 + (H1 - H0) * v;
      const s = 1 + 0.12 * Math.exp(-(((y - 135) / 10) ** 2));
      const r = layer ? -0.4 : groove(y);
      pos.push(Math.sin(u * 2 * Math.PI) * (A + r) * s, y, Math.cos(u * 2 * Math.PI) * (B + r) * s);
      uv.push(layer * 0.5 + 0.02 + 0.46 * u, 0.98 - 0.96 * v);
    }
    for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      // (b - a) runs round the body, (c - a) up: their cross product points out of the tube (the lining faces the other way)
      if (flip !== (layer === 1)) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  return { pos: Float32Array.from(pos), uv: Float32Array.from(uv), idx: Uint32Array.from(idx) };
}

/** Left half: blue under the middle of the tube (v > 0.5), red over it; right half (the lining): green. */
function tubePicture(): Picture {
  const W = 64;
  const data = new Uint8ClampedArray(W * W * 4);
  for (let j = 0; j < W; j += 1) for (let i = 0; i < W; i += 1) {
    const c = i >= W / 2 ? [40, 200, 40] : j >= W / 2 ? [40, 40, 200] : [200, 40, 40];
    data.set([c[0]!, c[1]!, c[2]!, 255], (j * W + i) * 4);
  }
  return { width: W, height: W, data };
}

/** Each texel of the garment's own triangles with its height in the file (y): visit(texel, y). */
function texelsByHeight(low: Mesh, rest: Float64Array, size: number, visit: (k: number, y: number) => void): void {
  const uv = low.uv!, f = low.faces;
  for (let t = 0; t < f.length / 3; t += 1) {
    const ax = uv[t * 6]! * size, ay = uv[t * 6 + 1]! * size, bx = uv[t * 6 + 2]! * size, by = uv[t * 6 + 3]! * size, cx = uv[t * 6 + 4]! * size, cy = uv[t * 6 + 5]! * size;
    const den = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (!(Math.abs(den) > 1e-12)) continue;
    for (let j = Math.max(0, Math.floor(Math.min(ay, by, cy))); j <= Math.min(size - 1, Math.ceil(Math.max(ay, by, cy))); j += 1) {
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx, cx))); i <= Math.min(size - 1, Math.ceil(Math.max(ax, bx, cx))); i += 1) {
        const px = i + 0.5, py = j + 0.5;
        const w1 = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / den, w2 = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / den, w0 = 1 - w1 - w2;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        visit(j * size + i, rest[f[t * 3]! * 3 + 1]! * w0 + rest[f[t * 3 + 1]! * 3 + 1]! * w1 + rest[f[t * 3 + 2]! * 3 + 1]! * w2);
      }
    }
  }
}

test('the atlas bake reads the outer side of a thick shell, its colour and its ridges, and nothing of the inner side', () => {
  // the outer side faces +z with ridges, the inner side 4 mm under it faces -z; both on the same file UVs but different colours
  const outer = patch(240, ridges);
  const inner = patch(120, () => 0, { flip: true, dz: -0.004 });
  for (let i = 0; i < inner.uv!.length; i += 2) inner.uv![i] = inner.uv![i]! * 0.5 + 0.5;
  for (let i = 0; i < outer.uv!.length; i += 2) outer.uv![i] = outer.uv![i]! * 0.5;
  const hi = join2(outer, inner);
  const low = patch(16, () => 0);
  const a = makeAtlas(low);
  assert.equal(a.charts, 1);
  const lowA = { ...low, uv: a.uv };
  const W = 32;
  const data = new Uint8ClampedArray(W * W * 4);
  for (let j = 0; j < W; j += 1) for (let i = 0; i < W; i += 1) data.set(i < W / 2 ? [220, 60, 40, 255] : [40, 200, 40, 255], (j * W + i) * 4);
  const b = bakeAtlas({ hi, low: lowA, rest: low.pos, chart: a.chart, size: S, picture: { width: W, height: W, data }, normalPicture: null });
  assert.ok(b.covered > 0.97, `covered ${b.covered}`);
  let green = 0, red = 0, n = 0;
  const tiltAt = new Map<number, number>();
  texelsByHeight(lowA, low.pos, S, (k) => {
    n += 1;
    const c = b.colour!;
    if (c[k * 4 + 1]! > c[k * 4]! + 60) green += 1;
    if (c[k * 4]! > c[k * 4 + 1]! + 60) red += 1;
    tiltAt.set(k, Math.acos(Math.min(1, (b.normal[k * 4 + 2]! / 255) * 2 - 1)));
  });
  assert.equal(green, 0);
  assert.ok(red > n * 0.98, `red ${red} of ${n}`);
  // the ridges tilt the map, the flat parts do not (wherever the atlas put them)
  let ridge = 0, flat = 0, rn = 0, fn = 0;
  const xOf = new Map<number, [number, number]>();
  const uv = lowA.uv!, f = lowA.faces;
  for (let t = 0; t < f.length / 3; t += 1) {
    // the triangle's centre in the file and in the picture
    const cx = (low.pos[f[t * 3]! * 3]! + low.pos[f[t * 3 + 1]! * 3]! + low.pos[f[t * 3 + 2]! * 3]!) / 3;
    const cy = (low.pos[f[t * 3]! * 3 + 1]! + low.pos[f[t * 3 + 1]! * 3 + 1]! + low.pos[f[t * 3 + 2]! * 3 + 1]!) / 3;
    const k = Math.floor(((uv[t * 6 + 1]! + uv[t * 6 + 3]! + uv[t * 6 + 5]!) / 3) * S) * S + Math.floor(((uv[t * 6]! + uv[t * 6 + 2]! + uv[t * 6 + 4]!) / 3) * S);
    xOf.set(k, [cx, cy]);
  }
  for (const [k, [x, y]] of xOf) {
    const tl = tiltAt.get(k) ?? 0;
    if (Math.abs(x - 0.5) < 0.04 || Math.abs(y - 0.3) < 0.04) {
      ridge += tl;
      rn += 1;
    } else if (Math.abs(x - 0.5) > 0.15 && Math.abs(y - 0.3) > 0.15) {
      flat += tl;
      fn += 1;
    }
  }
  assert.ok(rn > 0 && fn > 0);
  assert.ok(ridge / rn > (flat / fn) * 3 + 0.05, `ridge ${(ridge / rn).toFixed(3)} flat ${(flat / fn).toFixed(3)}`);
});

test('a stitched top fitted to the body: its own atlas carries the grooves and the colours, and a file facing inwards gives the same', async () => {
  await simplifierReady;
  const body = loadBody('male', new Uint8Array(readFileSync(join(avatars, 'male.glb'))));
  const prm = { ...defaultParams('top'), drape: 0 };
  const size = 512;
  const profiles: Array<{ groove: number; neck: number; smooth: number }> = [];
  for (const flip of [false, true]) {
    const src = stitchedTube(flip);
    const prepared = prepareSource({ ...src, image: null, normalImage: null, colour: [1, 1, 1] });
    const job = new FitJob(prepared.mesh, body, 'top');
    const r = job.run(prm);
    // a top always gets its own layout (a file's UVs often share one spot between several places of the cloth)
    assert.equal(r.uvMode, 'atlas');
    const t = job.atlasTarget!;
    assert.ok(t.rest.length === t.low.pos.length && t.chart.length === t.low.faces.length / 3);
    const b = bakeAtlas({ hi: prepared.full, low: t.low, rest: t.rest, chart: t.chart, size, picture: tubePicture(), normalPicture: null, turned: t.turned });
    assert.ok(b.covered > 0.9, `covered ${b.covered}`);
    if (flip) assert.ok(t.turned.every((x) => x === 1), 'the whole file turned');
    else assert.ok(t.turned.every((x) => x === 0), 'nothing turned');
    assert.ok(b.used > 0.95, `used ${b.used}`);
    const tilt = new Map<string, [number, number]>();
    let blue = 0, red = 0, low = 0, high = 0;
    texelsByHeight(t.low, t.rest, size, (k, y) => {
      const z = (b.normal[k * 4 + 2]! / 255) * 2 - 1;
      const key = y > 97 && y < 98.8 ? 'groove' : y > 147.4 && y < 148.6 ? 'neck' : y > 110 && y < 130 ? 'smooth' : '';
      if (key) {
        const e = tilt.get(key) ?? [0, 0];
        e[0] += Math.acos(Math.min(1, z));
        e[1] += 1;
        tilt.set(key, e);
      }
      const c = b.colour!;
      const R = c[k * 4]!, B = c[k * 4 + 2]!;
      if (y < 117) {
        low += 1;
        if (B > R + 60) blue += 1;
      } else if (y > 128) {
        high += 1;
        if (R > B + 60) red += 1;
      }
    });
    const mean = (k: string) => ((tilt.get(k)?.[0] ?? 0) / Math.max(1, tilt.get(k)?.[1] ?? 0)) * (180 / Math.PI);
    const p = { groove: mean('groove'), neck: mean('neck'), smooth: mean('smooth') };
    assert.ok(p.groove > p.smooth + 6 && p.neck > p.smooth + 6, `tilt (degrees) ${JSON.stringify(p)}`);
    assert.ok(p.smooth < 4, `smooth tilt ${p.smooth}`);
    assert.ok(blue > low * 0.97 && red > high * 0.97, `colours: blue ${blue}/${low}, red ${red}/${high}`);
    profiles.push(p);
  }
  for (const k of ['groove', 'neck', 'smooth'] as const) assert.ok(Math.abs(profiles[0]![k] - profiles[1]![k]) < 2, `${k}: ${profiles[0]![k]} vs ${profiles[1]![k]}`);
});

/** A sheet folded 70° along s = 0.5 (s across, t along the fold), n quads along t; across, columns at s = i / n, or with `shift`
 * at 0, (i + ½) / n and 1 (none on the fold for an even n). */
function roof(n: number, shift = false): Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const th = (70 * Math.PI) / 180;
  const across = shift ? [0, ...Array.from({ length: n }, (_, i) => (i + 0.5) / n), 1] : Array.from({ length: n + 1 }, (_, i) => i / n);
  const cols = across.length;
  for (let j = 0; j <= n; j += 1) for (let i = 0; i < cols; i += 1) {
    const s = across[i]!, t = j / n;
    if (s <= 0.5) pos.push(s, t, 0);
    else pos.push(0.5 + (s - 0.5) * Math.cos(th), t, -(s - 0.5) * Math.sin(th));
    uv.push(0.1 + 0.8 * s, 0.1 + 0.8 * t);
  }
  for (let j = 0; j < n; j += 1) for (let i = 0; i < cols - 1; i += 1) {
    const a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  return fromRender(pos, uv, idx, 1e-9);
}

test('a file triangle across two parts of the atlas is cut and drawn on both: no empty band along the fold', () => {
  // the garment has a vertex line on the fold, so its atlas has two parts meeting there; the file's triangles (3 cm) straddle it
  const low = roof(16);
  const a = makeAtlas(low);
  assert.equal(a.charts, 2);
  const lowA = { ...low, uv: a.uv };
  const hi = roof(32, true);
  const b = bakeAtlas({ hi, low: lowA, rest: low.pos, chart: a.chart, size: S, picture: null, normalPicture: null });
  assert.ok(b.split > 0, 'nothing was cut');
  // before, the triangles across the fold were left out: a band one file triangle wide without the file's surface
  assert.ok(b.covered > 0.985, `covered ${b.covered}`);
});
