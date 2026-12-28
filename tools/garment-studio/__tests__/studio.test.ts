/**
 * The garment studio's engine and controls. No garment file is committed (RULES M.5): the garments here are made in the test
 * (a sleeveless knit tube top as a closed shell with thickness, a pair of box shoes, a hair cap) and fitted to the real bodies.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { makeAtlas } from '../src/engine/atlas.ts';
import { loadBody, type Body } from '../src/engine/body.ts';
import { GlbWriter, readAccessor, readGlb, readSourceMesh } from '../src/engine/glb.ts';
import { writeGarmentGlb, ID_PATTERN } from '../src/engine/export.ts';
import { fromBase64, toBase64 } from '../src/engine/hide.ts';
import { knitPictures } from '../src/engine/knit.ts';
import { defaultParams, FitError, geometryKey, LIMITS, type Slot } from '../src/engine/params.ts';
import { FitJob, prepareSource } from '../src/engine/pipeline.ts';
import { simplifierReady } from '../src/engine/simplify.ts';
import { garmentId, History, sanitiseParams, slugify, SLIDERS } from '../src/app/controls.ts';

const here = dirname(fileURLToPath(import.meta.url));
const avatars = join(here, '..', '..', '..', 'assets', 'avatars');
const bodies = new Map<string, Body>();
function body(sex: 'female' | 'male'): Body {
  let b = bodies.get(sex);
  if (!b) {
    b = loadBody(sex, new Uint8Array(readFileSync(join(avatars, `${sex}.glb`))));
    bodies.set(sex, b);
  }
  return b;
}

/** A parametric surface (u around, v along) as triangles; `closeU` joins the last column to the first. */
function grid(nu: number, nv: number, at: (u: number, v: number) => [number, number, number], closeU: boolean, flip = false) {
  const pos: number[] = [];
  const idx: number[] = [];
  const cols = closeU ? nu : nu + 1;
  for (let j = 0; j <= nv; j += 1) for (let i = 0; i < cols; i += 1) pos.push(...at(i / nu, j / nv));
  for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) {
    const a = j * cols + i, b = j * cols + ((i + 1) % cols), c = a + cols, d = b + cols;
    if (flip) idx.push(a, b, c, b, d, c);
    else idx.push(a, c, b, b, c, d);
  }
  return { pos, idx };
}

function merge(parts: Array<{ pos: number[]; idx: number[] }>) {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const p of parts) {
    const o = pos.length / 3;
    pos.push(...p.pos);
    idx.push(...p.idx.map((i) => i + o));
  }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}

function glbOf(m: { pos: Float32Array; idx: Uint32Array }): Uint8Array {
  const w = new GlbWriter();
  const POSITION = w.accessor(m.pos, 5126, 'VEC3', 34962, true);
  const indices = w.accessor(m.idx, 5125, 'SCALAR', 34963);
  return w.glb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION }, indices }] }] });
}

/** A sleeveless tube top in centimetres: outer and inner walls 1 cm apart, joined round the hem and the neck. */
function tubeTop() {
  const H0 = 95, H1 = 150, A = 17, B = 12, T = 1;
  const ring = (u: number, r: number): [number, number] => [Math.sin(u * 2 * Math.PI) * (A + r), Math.cos(u * 2 * Math.PI) * (B + r)];
  const shape = (y: number) => 1 + 0.12 * Math.exp(-(((y - 135) / 10) ** 2));
  const outer = grid(48, 30, (u, v) => {
    const y = H0 + (H1 - H0) * v;
    const [x, z] = ring(u, T / 2);
    return [x * shape(y), y, z * shape(y)];
  }, true);
  const inner = grid(48, 30, (u, v) => {
    const y = H0 + (H1 - H0) * v;
    const [x, z] = ring(u, -T / 2);
    return [x * shape(y), y, z * shape(y)];
  }, true, true);
  const hem = grid(48, 1, (u, v) => {
    const [x, z] = ring(u, T / 2 - v * T);
    return [x * shape(H0), H0, z * shape(H0)];
  }, true, true);
  const neck = grid(48, 1, (u, v) => {
    const [x, z] = ring(u, T / 2 - v * T);
    return [x * shape(H1), H1, z * shape(H1)];
  }, true);
  return merge([outer, inner, hem, neck]);
}

/** Trousers in centimetres, a single surface: a hip tube from the crotch to the waist and two leg tubes from the crotch down. */
function trousers() {
  const ring = (cx: number, rx: number, rz: number, y0: number, y1: number, nu: number, nv: number) =>
    grid(nu, nv, (u, v) => [cx + Math.sin(u * 2 * Math.PI) * rx, y0 + (y1 - y0) * v, Math.cos(u * 2 * Math.PI) * rz], true);
  return merge([ring(0, 19, 13, 76, 106, 48, 12), ring(-10, 8.5, 9, 0, 78, 24, 30), ring(10, 8.5, 9, 0, 78, 24, 30)]);
}

function boxShoes() {
  const shoe = (cx: number) => {
    const L = 0.27, W = 0.1, Ht = 0.09;
    const c = [
      [cx - W / 2, 0, -0.08], [cx + W / 2, 0, -0.08], [cx + W / 2, 0, -0.08 + L], [cx - W / 2, 0, -0.08 + L],
      [cx - W / 2, Ht, -0.08], [cx + W / 2, Ht, -0.08], [cx + W / 2, Ht * 0.6, -0.08 + L], [cx - W / 2, Ht * 0.6, -0.08 + L],
    ].flat();
    const f = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
    return { pos: c, idx: f };
  };
  return merge([shoe(-0.14), shoe(0.14)]);
}

function hairCap() {
  return merge([grid(40, 20, (u, v) => {
    const th = u * 2 * Math.PI, ph = v * Math.PI * 0.62;
    return [Math.sin(ph) * Math.sin(th) * 0.12, Math.cos(ph) * 0.13, Math.sin(ph) * Math.cos(th) * 0.13 - 0.01];
  }, true), grid(40, 20, (u, v) => {
    const th = u * 2 * Math.PI, ph = v * Math.PI * 0.62;
    return [Math.sin(ph) * Math.sin(th) * 0.1, Math.cos(ph) * 0.11, Math.sin(ph) * Math.cos(th) * 0.11 - 0.01];
  }, true, true)]);
}

async function fit(slot: Slot, sex: 'female' | 'male', m: { pos: Float32Array; idx: Uint32Array }, over: Partial<ReturnType<typeof defaultParams>> = {}) {
  await simplifierReady;
  const src = readSourceMesh(glbOf(m));
  const prep = prepareSource(src);
  const job = new FitJob(prep.mesh, body(sex), slot);
  return job.run({ ...defaultParams(slot), ...over });
}

function checkSkin(r: { joints: Uint16Array; weights: Float32Array }) {
  for (let i = 0; i < r.weights.length; i += 4) {
    const s = r.weights[i]! + r.weights[i + 1]! + r.weights[i + 2]! + r.weights[i + 3]!;
    assert.ok(Math.abs(s - 1) < 1e-3, `weights of vertex ${i / 4} sum to ${s}`);
    for (let k = 0; k < 4; k += 1) assert.ok(r.joints[i + k]! < 52);
  }
}

test('both bodies load with their landmarks in the measured ranges', () => {
  for (const sex of ['female', 'male'] as const) {
    const b = body(sex);
    assert.equal(b.jointNames.length, 52);
    const lm = b.lm;
    assert.ok(Math.abs(lm.headTopY - 1.9) < 0.01, `${sex} head top ${lm.headTopY}`);
    assert.ok(lm.armpitY > 1.4 && lm.armpitY < 1.55, `${sex} armpit ${lm.armpitY}`);
    assert.ok(lm.crotchY > 0.85 && lm.crotchY < 1.0, `${sex} crotch ${lm.crotchY}`);
    assert.ok(lm.chestHalfWidth > 0.1 && lm.chestHalfWidth < 0.22);
    const c = b.closest(0, 1.3, 0.5, { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, dist: 0, gap: 0, face: 0 });
    assert.ok(c && c.gap > 0.3, 'a point in front of the chest is outside the body');
  }
});

test('a tube top in centimetres is scaled, fitted outside the skin and skinned', async () => {
  for (const sex of ['female', 'male'] as const) {
    const r = await fit('top', sex, tubeTop());
    const rep = r.report;
    assert.ok(rep.triangles <= LIMITS.maxTriangles && rep.triangles > 1000, `${sex}: ${rep.triangles} triangles`);
    assert.equal(rep.inside, 0, `${sex}: nothing inside the body`);
    assert.ok(rep.gapMeanMm > 3 && rep.gapMeanMm < 40, `${sex}: mean gap ${rep.gapMeanMm} mm`);
    assert.ok(rep.openings.length >= 2, `${sex}: hem and neck stay open (${rep.openings})`);
    // a closed shell with thickness faces both ways: it is never turned inside out
    assert.ok(!rep.notes.some((n) => /faced the body/.test(n)), rep.notes.join(' | '));
    // only the outer wall is left: the fitted surface has about the area of one wall, not two
    let ys = [Infinity, -Infinity];
    for (let i = 1; i < r.pos.length; i += 3) ys = [Math.min(ys[0]!, r.pos[i]!), Math.max(ys[1]!, r.pos[i]!)];
    assert.ok(ys[1]! > 1.35 && ys[1]! < 1.7, `${sex}: top at ${ys[1]}`);
    assert.ok(rep.hiddenBodyTriangles > 300, `${sex}: hides the covered torso (${rep.hiddenBodyTriangles})`);
    checkSkin(r);
    const glb = writeGarmentGlb(body(sex), r, `${sex}_top_test`, r.hides, { wrap: 'repeat', roughness: 0.9, metalness: 0 }, {});
    assert.ok(glb.length < LIMITS.maxGlbBytes);
    const back = readGlb(glb);
    const ex = back.doc.meshes![0]!.extras as { hidesBodyTriangles: { count: number; mask: string }; garmentLook: { wrap: string } };
    assert.equal(ex.hidesBodyTriangles.count, body(sex).idx.length / 3);
    assert.equal(fromBase64(ex.hidesBodyTriangles.mask).length, Math.ceil(ex.hidesBodyTriangles.count / 8));
    assert.equal(ex.garmentLook.wrap, 'repeat');
    assert.equal(back.doc.skins![0]!.joints.length, 52);
    const ibm = readAccessor(back, back.doc.skins![0]!.inverseBindMatrices!).data;
    const ibm0 = readAccessor(body(sex).glb, body(sex).glb.doc.skins![0]!.inverseBindMatrices!).data;
    assert.deepEqual(Array.from(ibm), Array.from(ibm0), 'inverse bind matrices are the body\'s');
  }
});

test('length and width settings move the fitted top', async () => {
  const a = await fit('top', 'male', tubeTop());
  const b = await fit('top', 'male', tubeTop(), { lengthScale: 1.25, widthScale: 1.1 });
  const lowest = (p: Float32Array) => {
    let y = Infinity;
    for (let i = 1; i < p.length; i += 3) y = Math.min(y, p[i]!);
    return y;
  };
  assert.ok(lowest(b.pos) < lowest(a.pos) - 0.03, `longer hem: ${lowest(a.pos)} -> ${lowest(b.pos)}`);
  assert.ok(b.report.gapMeanMm > a.report.gapMeanMm, 'wider sits further from the skin');
});

test('trousers in centimetres go on the legs, outside the skin, and the waist and both hems stay open', async () => {
  for (const sex of ['female', 'male'] as const) {
    const r = await fit('bottom', sex, trousers());
    const b = body(sex);
    assert.equal(r.report.inside, 0, `${sex}: nothing inside the body`);
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < r.pos.length; i += 3) {
      lo = Math.min(lo, r.pos[i]!);
      hi = Math.max(hi, r.pos[i]!);
    }
    assert.ok(hi > b.lm.crotchY + 0.05 && hi < b.lm.waistY + 0.08, `${sex}: waist at ${hi}`);
    assert.ok(lo > 0 && lo < 0.25, `${sex}: hems at ${lo}`);
    assert.ok(r.report.openings.length >= 3, `${sex}: waist and two hems open (${r.report.openings.length})`);
    // made with its normals facing in (as some exports are): every part is turned out before the outer layer is chosen
    assert.ok(r.report.notes.some((n) => /3 part\(s\) faced the body/.test(n)), r.report.notes.join(' | '));
    // the legs follow the legs: no vertex below the knees is weighted to the hips alone or to an arm
    const hips = b.jointIndex.get('Hips')!;
    for (let v = 0; v < r.pos.length / 3; v += 1) {
      if (r.pos[v * 3 + 1]! > b.lm.kneeY - 0.05) continue;
      assert.ok(r.weights[v * 4]! < 0.99 || r.joints[v * 4] !== hips, `${sex}: a shin vertex follows the hips only`);
    }
    checkSkin(r);
  }
});

test('box shoes in metres land on the feet, follow only the feet and hide only the feet', async () => {
  const r = await fit('shoes', 'female', boxShoes());
  assert.equal(r.report.inside, 0);
  let lo = Infinity;
  const xs: number[] = [];
  for (let i = 0; i < r.pos.length; i += 3) {
    lo = Math.min(lo, r.pos[i + 1]!);
    xs.push(r.pos[i]!);
  }
  assert.ok(lo > -0.01 && lo < 0.03, `sole at ${lo}`);
  assert.ok(xs.some((x) => x > 0.08) && xs.some((x) => x < -0.08), 'one shoe on each side');
  // no UVs in the file: one colour with the file's own (flat) pictures, never the knit pattern on a single UV point
  assert.equal(r.uvMode, 'source');
  const b = body('female');
  const feet = new Set(['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'].map((n) => b.jointIndex.get(n)!));
  for (let i = 0; i < r.weights.length; i += 1) if (r.weights[i]! > 0) assert.ok(feet.has(r.joints[i]!), `joint ${b.jointNames[r.joints[i]!]}`);
  checkSkin(r);
  let hiddenAbove = 0;
  for (let t = 0; t < r.hides.flags.length; t += 1) {
    if (!r.hides.flags[t]) continue;
    for (let k = 0; k < 3; k += 1) if (b.pos[b.idx[t * 3 + k]! * 3 + 1]! > 0.2) hiddenAbove += 1;
  }
  assert.equal(hiddenAbove, 0, 'no body triangle above the ankles is hidden');
});

test('a hair cap sits on the head and never hides the face', async () => {
  for (const sex of ['female', 'male'] as const) {
    const r = await fit('hair', sex, hairCap());
    const b = body(sex);
    assert.equal(r.report.inside, 0);
    let top = -Infinity;
    for (let i = 1; i < r.pos.length; i += 3) top = Math.max(top, r.pos[i]!);
    assert.ok(top > 1.9 && top < 1.96, `${sex}: hair top ${top}`);
    for (let t = 0; t < r.hides.flags.length; t += 1) {
      if (!r.hides.flags[t]) continue;
      for (let k = 0; k < 3; k += 1) {
        const v = b.idx[t * 3 + k]!;
        const y = b.pos[v * 3 + 1]!, z = b.pos[v * 3 + 2]!;
        assert.ok(!(z > b.lm.headZ + 0.03 && y < b.lm.eyeY + 0.03), `${sex}: a face triangle is hidden (y ${y}, z ${z})`);
      }
    }
    checkSkin(r);
  }
});

test('a file the placement cannot read stops with a reason instead of hanging', async () => {
  const flat = merge([{ pos: [0, 0, 0, 1, 0, 0, 0, 1, 0], idx: [0, 1, 2] }]);
  await assert.rejects(fit('top', 'female', flat), (e: unknown) => e instanceof FitError && e.code === 'no_chest');
  await assert.rejects(fit('bottom', 'male', flat), (e: unknown) => e instanceof FitError && e.code === 'no_hips');
  // the shoes read as a top: no chest between their two boxes
  await assert.rejects(fit('top', 'male', boxShoes()), (e: unknown) => e instanceof FitError);
});

test('a triangle whose corners lie on one line gets its place in the picture too, and nothing hangs', () => {
  const pos = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 2, 2, 3, 3, 3, 2.5, 2.5, 2.5]);
  const a = makeAtlas({ pos, faces: Uint32Array.from([0, 1, 2, 3, 4, 5]), uv: null } as unknown as Parameters<typeof makeAtlas>[0]);
  assert.equal(a.uv.length, 12);
  assert.ok([...a.uv].every((x) => x >= 0 && x <= 1));
});

test('the knit pictures and base64 round trip', () => {
  const k = knitPictures([120, 110, 100], 64);
  assert.equal(k.base.length, 64 * 64 * 4);
  assert.equal(k.normal.length, 64 * 64 * 4);
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => (i * 37) & 255);
  for (const n of [0, 1, 2, 3, 999, 1000]) assert.deepEqual(Array.from(fromBase64(toBase64(bytes.subarray(0, n)))), Array.from(bytes.subarray(0, n)));
  assert.equal(toBase64(Uint8Array.from([104, 105])), Buffer.from('hi').toString('base64'));
});

test('ids, names and stored settings are checked', () => {
  assert.equal(slugify('Gri Çizgili Tişört'), 'gri_cizgili_tisort');
  assert.equal(slugify('  Ağır --- Örgü Kazak  '), 'agir_orgu_kazak');
  assert.equal(garmentId('male', 'bottom', 'Denim trousers'), 'male_bottom_denim_trousers');
  assert.equal(garmentId('female', 'hair', '***'), '');
  assert.ok(ID_PATTERN.test('female_shoes_white_sneaker'));
  assert.ok(!ID_PATTERN.test('female_hat_x') && !ID_PATTERN.test('Female_top_x'));
  const s = sanitiseParams('top', { scale: 9, ease: -1, hemCut: 0, sleeveCut: 0.3, texture: 'knit', tint: [2, 0.5, 'x'], strokes: [{ x: 0, y: 1, z: 0, radius: 1, amount: 1, mode: 'push' }, { x: 'bad' }] });
  assert.equal(s.scale, 1.4);
  assert.equal(s.ease, 0);
  assert.equal(s.hemCut, 0);
  assert.equal(s.sleeveCut, 0.3);
  assert.equal(s.texture, 'knit');
  assert.deepEqual(s.tint, [1, 1, 1]);
  assert.equal(s.strokes.length, 1);
  assert.equal(s.strokes[0]!.radius, 0.12);
  assert.equal(sanitiseParams('shoes', { texture: 'knit' }).texture, 'source');
  for (const sl of SLIDERS) assert.ok(sl.min < sl.max && sl.step > 0, sl.key);
  const a = defaultParams('top');
  assert.equal(geometryKey(a), geometryKey({ ...a, roughness: 0.1, tint: [0.5, 0.5, 0.5] }));
  assert.notEqual(geometryKey(a), geometryKey({ ...a, ease: 0.02 }));
});

test('history undoes and redoes whole settings', () => {
  const h = new History({ a: 1 });
  assert.equal(h.commit({ a: 1 }), false);
  h.commit({ a: 2 });
  h.commit({ a: 3 });
  assert.deepEqual(h.undo(), { a: 2 });
  assert.deepEqual(h.undo(), { a: 1 });
  assert.equal(h.undo(), null);
  assert.deepEqual(h.redo(), { a: 2 });
  h.commit({ a: 9 });
  assert.equal(h.redo(), null);
  assert.ok(h.canUndo);
});
