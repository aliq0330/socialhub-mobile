/**
 * The importer (`src/import/registry.ts`): a package made here (a tube top fitted to the man, the app's own knit pictures standing in
 * for the studio's) is accepted, a broken one is refused with its reasons, and the registry's text changes land in the real files'
 * current text (in memory: nothing is written, no garment is committed).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadBody } from '../src/engine/body.ts';
import { GlbWriter, readSourceMesh } from '../src/engine/glb.ts';
import { writeGarmentGlb } from '../src/engine/export.ts';
import { toBase64 } from '../src/engine/hide.ts';
import { defaultParams } from '../src/engine/params.ts';
import { FitJob, prepareSource } from '../src/engine/pipeline.ts';
import { simplifierReady } from '../src/engine/simplify.ts';
import {
  addName, addThirdParty, addToAssets, addToClothes, addToTypes, checkFiles, isRegistered, jpegSize, parsePackage, REGISTRY_FILES, registryChanges, type RegistryFile,
} from '../src/import/registry.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const avatars = join(root, 'assets', 'avatars');
const bodyBytes = (sex: string) => new Uint8Array(readFileSync(join(avatars, `${sex}.glb`)));
const picture = (kind: 'base' | 'normal') => new Uint8Array(readFileSync(join(avatars, 'clothes', `male_sweater_taupe_knit_${kind}.jpg`)));

function tube(): Uint8Array {
  const pos: number[] = [];
  const idx: number[] = [];
  const N = 40, R = 24;
  for (const r of [0.2, 0.19]) {
    const o = pos.length / 3;
    for (let j = 0; j <= R; j += 1) for (let i = 0; i < N; i += 1) {
      const a = (i / N) * 2 * Math.PI;
      pos.push(Math.sin(a) * r, 0.95 + (0.55 * j) / R, Math.cos(a) * r * 0.7);
    }
    for (let j = 0; j < R; j += 1) for (let i = 0; i < N; i += 1) {
      const a = o + j * N + i, b = o + j * N + ((i + 1) % N), c = a + N, d = b + N;
      if (r === 0.2) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  const w = new GlbWriter();
  const POSITION = w.accessor(Float32Array.from(pos), 5126, 'VEC3', 34962, true);
  const indices = w.accessor(Uint32Array.from(idx), 5125, 'SCALAR', 34963);
  return w.glb({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION }, indices }] }] });
}

let made: string | null = null;
async function packageJson(over: Record<string, unknown> = {}, metaOver: Record<string, unknown> = {}): Promise<string> {
  if (!made) {
    await simplifierReady;
    const body = loadBody('male', bodyBytes('male'));
    const job = new FitJob(prepareSource(readSourceMesh(tube())).mesh, body, 'top');
    const r = job.run({ ...defaultParams('top'), texture: 'knit' });
    const glb = writeGarmentGlb(body, r, 'male_top_test_tube', r.hides, { wrap: 'repeat', roughness: 0.9, metalness: 0 }, {});
    made = JSON.stringify({
      format: 'socialhub-garment', version: 1,
      meta: {
        id: 'male_top_test_tube', slot: 'top', sex: 'male', names: { tr: 'Deneme tüp üst', en: 'Test tube top' }, triangles: r.report.triangles,
        source: { fileName: 'tube.glb', triangles: 1920 }, settings: {}, report: {}, createdAt: '2026-12-17T08:00:00.000Z',
      },
      glb: toBase64(glb), base: toBase64(picture('base')), normal: toBase64(picture('normal')),
    });
  }
  const p = JSON.parse(made) as Record<string, unknown> & { meta: Record<string, unknown> };
  return JSON.stringify({ ...p, ...over, meta: { ...p.meta, ...metaOver } });
}

test('a package from the studio is accepted for its own body', async () => {
  const pkg = parsePackage(await packageJson());
  assert.equal(pkg.id, 'male_top_test_tube');
  assert.deepEqual(pkg.names, { tr: 'Deneme tüp üst', en: 'Test tube top' });
  const r = checkFiles(pkg, bodyBytes('male'));
  assert.ok(r.triangles > 1000 && r.triangles <= 12000, `${r.triangles}`);
  assert.ok(r.hidden > 300, `hides ${r.hidden}`);
  assert.deepEqual(jpegSize(pkg.base), [512, 512]);
});

test('the same package is refused for the other body (joints, matrices and mask are the man\'s)', async () => {
  const pkg = parsePackage(await packageJson());
  assert.throws(() => checkFiles(pkg, bodyBytes('female')), /inverse bind matrices are not the male's|body mask/);
});

test('broken packages are refused with every reason', async () => {
  assert.throws(() => parsePackage('not json'), /not JSON/);
  assert.throws(() => parsePackage(JSON.stringify({ format: 'x', version: 2, meta: {} })), (e: Error) =>
    /format/.test(e.message) && /version/.test(e.message) && /id/.test(e.message) && /glb is missing/.test(e.message));
  await assert.rejects(async () => parsePackage(await packageJson({}, { id: 'female_top_test_tube' })), /does not start with male_top_/);
  await assert.rejects(async () => parsePackage(await packageJson({}, { names: { tr: 'a|b', en: '' } })), (e: Error) => /tr name holds/.test(e.message) && /en name is empty/.test(e.message));
  await assert.rejects(async () => parsePackage(await packageJson({ glb: '***' })), /glb is not base64/);
  const pkg = parsePackage(await packageJson({ normal: toBase64(new Uint8Array([1, 2, 3, 4])) }));
  assert.throws(() => checkFiles(pkg, bodyBytes('male')), /normal picture is not a JPEG/);
});

test('the registry changes land in the real files and are idempotent', async () => {
  const pkg = parsePackage(await packageJson());
  const texts = Object.fromEntries(Object.entries(REGISTRY_FILES).map(([k, p]) => [k, readFileSync(join(root, p), 'utf8')])) as Record<RegistryFile, string>;
  assert.equal(isRegistered(texts.types, pkg.id), false);
  assert.equal(isRegistered(texts.types, 'male_sweater_taupe_knit'), true);
  const out = registryChanges(texts, pkg, 9000);
  assert.ok(isRegistered(out.types, pkg.id));
  assert.match(out.types, /',\n {2}'male_top_test_tube',\n\] as const;/);
  assert.match(out.clothes, /\{ id: 'male_top_test_tube', slot: 'top', sex: 'male' \},\n\];/);
  assert.match(out.assets, /male_top_test_tube: \{\n {4}mesh: require\('\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/assets\/avatars\/clothes\/male_top_test_tube\.glb'\),/);
  assert.match(out.tr, /\n {4}male_top_test_tube: "Deneme tüp üst",\n {2}\},/);
  assert.match(out.en, /\n {4}male_top_test_tube: "Test tube top",\n {2}\},/);
  assert.match(out.thirdParty, /\| `clothes\/male_top_test_tube\.glb` \| The man's top "Test tube top": a Meshy model supplied by the owner as `tube\.glb` \(1,920 triangles\)/);
  assert.ok(out.thirdParty.indexOf('male_top_test_tube') < out.thirdParty.indexOf('<!-- free-clothes:start'), 'not in the free clothes table');
  // nothing else in the files moves
  for (const k of Object.keys(texts) as RegistryFile[]) assert.ok(out[k].length > texts[k].length && out[k].startsWith(texts[k].slice(0, 200)), k);
  // a second run changes nothing; a new name replaces the old one
  const again = registryChanges(out, pkg, 9000);
  for (const k of Object.keys(texts) as RegistryFile[]) assert.equal(again[k], out[k], k);
  const renamed = addName(out.tr, pkg.id, 'Yeni ad', 'tr');
  assert.ok(renamed.includes('male_top_test_tube: "Yeni ad",') && !renamed.includes('Deneme tüp üst'));
  // a file that changed shape is refused, not silently skipped
  assert.throws(() => addToTypes('export const OTHER = [];', 'x'), /place to edit was not found/);
  assert.throws(() => addToClothes('', pkg), /not found/);
  assert.throws(() => addToAssets('', pkg.id), /not found/);
  assert.throws(() => addThirdParty('| a | b |', pkg, 1), /no garment row/);
});
