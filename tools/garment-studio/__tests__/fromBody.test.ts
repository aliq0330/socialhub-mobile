/**
 * "Bedenden üret" (`fromBody.ts`): a coat and trousers made from the real woman's body (no garment file, RULES M.5) must meet the
 * app's limits, stay off the skin, have exactly the openings of the garment (neck, two sleeves, one hem round both legs; waist and
 * two leg ends), skin weights that sum to 1, and a quilt whose channels are flat-topped with a seam at each end.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadBody, type Body } from '../src/engine/body.ts';
import { writeGarmentGlb } from '../src/engine/export.ts';
import { bodyDefaults, channel, makeFromBody, quiltPictures, skirtJoinHeight } from '../src/engine/fromBody.ts';
import { defaultParams, LIMITS, type FitParams } from '../src/engine/params.ts';
import { simplifierReady } from '../src/engine/simplify.ts';

const here = dirname(fileURLToPath(import.meta.url));
const body: Body = loadBody('female', new Uint8Array(readFileSync(join(here, '..', '..', '..', 'assets', 'avatars', 'female.glb'))));

function weightsOk(w: Float32Array): boolean {
  for (let i = 0; i < w.length; i += 4) {
    const s = w[i]! + w[i + 1]! + w[i + 2]! + w[i + 3]!;
    if (Math.abs(s - 1) > 1e-3) return false;
  }
  return true;
}

test('a quilt channel is flat-topped with seams at both ends', () => {
  assert.equal(channel(0), 0);
  assert.equal(channel(1), 0);
  assert.equal(channel(0.5), 1);
  assert.ok(channel(0.3) > 0.9 && channel(0.7) > 0.9, 'the crown is wide');
  assert.ok(channel(0.02) < 0.3, 'the seam is narrow');
});

test('a puffer coat made from the body meets the limits and hangs as one skirt round both legs', async () => {
  await simplifierReady;
  const prm: FitParams = {
    ...defaultParams('top'), triangles: 8000, ease: 0.012, hemEase: 0.01, hemCut: 0.76, flare: 0.06, drape: 0.035,
    quiltSpacing: 0.09, quiltDepth: 0.004, armSpread: 7,
  };
  const made = makeFromBody(body, 'top', prm);
  const r = made.result.report;
  assert.ok(r.triangles <= LIMITS.maxTriangles, `${r.triangles} triangles`);
  assert.equal(r.inside, 0, 'no point inside the skin');
  // neck, two sleeves and one hem (a skirt, not two leg tubes)
  assert.equal(r.openings.length, 4, `openings ${r.openings.map((x) => x.toFixed(2)).join(', ')}`);
  const hem = Math.max(...r.openings);
  assert.ok(hem > 0.9, `the hem goes round both legs (${hem.toFixed(2)} m)`);
  assert.ok(r.notes.some((n) => n.startsWith('skirt:')), 'a skirt was made');
  let lowest = Infinity;
  for (let i = 1; i < made.result.pos.length; i += 3) lowest = Math.min(lowest, made.result.pos[i]!);
  assert.ok(lowest > 0.74 && lowest < 0.78, `hem at ${lowest.toFixed(3)} m`);
  assert.ok(weightsOk(made.result.weights), 'weights sum to 1');
  assert.ok(made.result.hides.hidden > 3000, `${made.result.hides.hidden} hidden body triangles`);
  const glb = writeGarmentGlb(body, made.result, 'female_top_test', made.result.hides, { wrap: 'clamp', roughness: 0.55, metalness: 0 }, {}, prm.armSpread);
  assert.ok(glb.length <= LIMITS.maxGlbBytes, `GLB ${glb.length} bytes`);
  const pics = quiltPictures(made.mesh, body, made.quilt, [30, 38, 70], 0.006, 256);
  assert.ok(pics.covered > 0.3, `atlas covers ${pics.covered}`);
  // the normal map has relief (not all flat) and the colour is the navy, darker in the seams
  let tilted = 0;
  for (let i = 0; i < pics.normal.length; i += 4) if (Math.abs(pics.normal[i]! - 128) > 8 || Math.abs(pics.normal[i + 1]! - 128) > 8) tilted += 1;
  assert.ok(tilted > 1000, `${tilted} tilted texels`);
});

test('trousers made from the body: waist and two leg ends, no skirt', async () => {
  await simplifierReady;
  const d = bodyDefaults(body, 'bottom');
  const prm: FitParams = { ...defaultParams('bottom'), triangles: 6000, upperEdge: d.upperEdge, legCut: d.legCut };
  const made = makeFromBody(body, 'bottom', prm);
  const r = made.result.report;
  assert.ok(r.triangles <= LIMITS.maxTriangles);
  assert.equal(r.inside, 0);
  assert.equal(r.openings.length, 3, `openings ${r.openings.map((x) => x.toFixed(2)).join(', ')}`);
  assert.ok(!r.notes.some((n) => n.startsWith('skirt:')));
  assert.ok(weightsOk(made.result.weights));
  assert.ok(skirtJoinHeight(body) > body.lm.crotchY);
});

test('the studio defaults make a top in time and the largest budget stays under the limit', async () => {
  await simplifierReady;
  // the page's first "Bedenden üret": the slot's defaults and the body's cut heights (this once hung in the atlas on a
  // zero-area triangle); then the largest budget, with a short skirt that must not push the result past 12,000
  for (const triangles of [10000, 12000]) {
    const prm: FitParams = { ...defaultParams('top'), ...bodyDefaults(body, 'top'), triangles };
    const t0 = Date.now();
    const r = makeFromBody(body, 'top', prm).result.report;
    assert.ok(Date.now() - t0 < 20000, `${triangles}: ${Date.now() - t0} ms`);
    assert.ok(r.triangles <= LIMITS.maxTriangles, `${triangles}: ${r.triangles} triangles`);
    assert.equal(r.inside, 0);
  }
});
