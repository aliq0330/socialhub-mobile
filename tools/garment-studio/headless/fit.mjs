// Fits a garment file to a body with the garment studio's own worker (same FitJob and package as the page), in headless Chromium,
// and writes the package the page's "İndir" would save. Then: npm run studio:import -- <package> [--dry-run].
//
//   npm run studio:build
//   node tools/garment-studio/headless/fit.mjs <garment.glb> <female|male> <top|bottom|shoes|hair> <id> "<tr name>" "<en name>" '<params json>' <out.garment.json>
//
// <params json> overrides the slot's defaults (`src/engine/params.ts`), e.g. '{"triangles":7000,"looseness":0.35,"lengthScale":1.08}'.
// <garment.glb> = --body: the garment is made from the body ("Bedenden üret", `src/engine/fromBody.ts`; tops and bottoms), no file.
// Prints the fit report (triangles, gap, points inside the skin, hidden body triangles, notes) and the file sizes.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, '..', 'dist');
const [file, sex, slot, id, tr, en, params = '{}', out = `${id}.garment.json`] = process.argv.slice(2);
if (!file || !sex || !slot || !id || !tr || !en) {
  console.error('usage: fit.mjs <garment.glb> <sex> <slot> <id> <tr> <en> [params json] [out]');
  process.exit(2);
}
const fromBody = file === '--body';
const garment = fromBody ? Buffer.alloc(0) : readFileSync(resolve(file));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('http://studio.local/**', (r) => {
  const name = new URL(r.request().url()).pathname.slice(1);
  try {
    const body = name === 'garment.glb' ? garment : readFileSync(join(DIST, name));
    r.fulfill({ status: 200, body, contentType: name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
  } catch {
    r.fulfill({ status: 404, body: '' });
  }
});
await page.goto('http://studio.local/none').catch(() => undefined);
const res = await page.evaluate(async ({ sex, slot, id, tr, en, params, name, fromBody }) => {
  const w = new Worker('http://studio.local/worker.js', { type: 'module' });
  let seq = 0;
  const call = (msg) => new Promise((ok, bad) => {
    const s = ++seq;
    const h = (e) => {
      const m = e.data;
      if (m.seq !== s || m.t === 'progress') return;
      w.removeEventListener('message', h);
      if (m.t === 'error') bad(new Error(`${m.message} ${m.code ?? ''}`));
      else ok(m);
    };
    w.addEventListener('message', h);
    w.postMessage({ ...msg, seq: s });
  });
  const loaded = fromBody
    ? await call({ t: 'make', sex, slot })
    : await call({ t: 'load', slot, file: await (await fetch('http://studio.local/garment.glb')).arrayBuffer(), name });
  // the slot's defaults as in params.ts (defaultParams); the overrides on top
  const base = {
    rotY: 0, scale: 1, offsetX: 0, offsetY: 0, offsetZ: 0, widthScale: 1, depthScale: 1, limbAngle: 0, limbScale: 1, lengthScale: 1,
    triangles: 10000, ease: 0.009, hemEase: 0.01, looseness: 0.15, smooth: 10, drape: 0, straightEdges: true, thickEdges: true,
    hemCut: 0, sleeveCut: 0, legCut: 0, texture: 'source', tint: [1, 1, 1], knitColour: null, roughness: 0.9, metalness: 0,
    textureSize: 1024, detail: 1, armSpread: 0, upperEdge: 0, flare: 0, quiltSpacing: 0, quiltDepth: 0, strokes: [],
  };
  const perSlot = {
    top: { drape: 0.015 },
    bottom: { ease: 0.008, hemEase: 0.012, looseness: 0.25 },
    shoes: { triangles: 7000, ease: 0.003, hemEase: 0, looseness: 1, smooth: 0, straightEdges: false, thickEdges: false, roughness: 0.6 },
    hair: { triangles: 9000, ease: 0.004, hemEase: 0, looseness: 1, smooth: 0, straightEdges: false, thickEdges: false, roughness: 0.75 },
  };
  const prm = { ...base, ...perSlot[slot], ...params };
  // a made garment's cut heights start at the body's defaults, as on the page
  if (loaded.info.made) for (const k of ['upperEdge', 'hemCut', 'sleeveCut', 'legCut']) if (!prm[k]) prm[k] = loaded.info.made[k];
  const fitted = await call({ t: 'fit', sex, slot, prm });
  let pkg = null;
  let error = null;
  try {
    pkg = await call({ t: 'package', sex, slot, prm, meta: { id, names: { tr, en } } });
  } catch (e) {
    error = String(e);
  }
  return { info: loaded.info, report: fitted.mesh.report, uvMode: fitted.mesh.uvMode, error, json: pkg?.json ?? null, sizes: pkg ? { glb: pkg.glbBytes, base: pkg.baseBytes, normal: pkg.normalBytes } : null };
}, { sex, slot, id, tr, en, params: JSON.parse(params), name: file.split('/').pop(), fromBody });
await browser.close();
if (res.json) writeFileSync(out, res.json);
const { json, ...rest } = res;
console.log(JSON.stringify(rest, null, 1));
if (!json) {
  console.error(`no package written: ${res.error}`);
  process.exit(1);
}
console.log(`written: ${out}`);
