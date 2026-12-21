// Renders registered garments on a body from the repository's own files (assets/avatars), put together like the app's rig
// (render-page.js), in headless Chromium with software WebGL. For the owner's front / side / back renders and clip poses (RULES M.5).
//
//   node tools/garment-studio/headless/render.mjs <female|male> <garment ids, comma separated, or none> <out prefix> ['<shots json>']
//
// shots: [[clip ("" = T-pose), time s, view (front|side|back|three), close (0|1)], ...]; the default is the M.5 set.
// Writes <out prefix>_<n>.png (700 x 900) and <out prefix>_sheet.png (all shots, 3 a row).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const AV = join(root, 'assets', 'avatars');
const [sex, ids, prefix, shotsArg] = process.argv.slice(2);
if (!sex || !ids || !prefix) {
  console.error('usage: render.mjs <sex> <ids|none> <out prefix> [shots json]');
  process.exit(2);
}
const garments = ids === 'none' ? [] : ids.split(',');
const shots = shotsArg ? JSON.parse(shotsArg) : [
  ['', 0, 'front', 0], ['', 0, 'side', 0], ['', 0, 'back', 0], ['', 0, 'front', 1], ['Idle_11', 1, 'three', 1], ['Walking', 0.4, 'three', 0],
  ['Running', 0.3, 'side', 0], ['Sit_and_Drink', 2, 'front', 0], ['Cheer_with_Both_Hands_1', 1, 'front', 0],
];
const bundle = await build({ entryPoints: [join(here, 'render-page.js')], bundle: true, format: 'esm', write: false, logLevel: 'warning', nodePaths: [join(root, 'node_modules')] });
const js = bundle.outputFiles[0].contents;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 700, height: 900 } });
await page.route('http://render.local/**', (r) => {
  const p = new URL(r.request().url()).pathname;
  if (p === '/') return r.fulfill({ body: '<html><body style="margin:0"><script type="module" src="/page.js"></script></body></html>', contentType: 'text/html' });
  if (p === '/page.js') return r.fulfill({ body: Buffer.from(js), contentType: 'text/javascript' });
  try {
    return r.fulfill({ body: readFileSync(join(AV, p.slice(3))), contentType: p.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream' });
  } catch {
    return r.fulfill({ status: 404, body: '' });
  }
});
page.on('pageerror', (e) => console.error('[page]', e.message));
await page.goto('http://render.local/');
await page.waitForFunction(() => window.setup);
await page.evaluate(([s, g]) => window.setup(s, g), [sex, garments]);
const files = [];
for (const [i, s] of shots.entries()) {
  await page.evaluate(([c, t, v, cl]) => window.shot(c, t, v, !!cl), s);
  const f = `${prefix}_${i}.png`;
  await page.screenshot({ path: f });
  files.push(f);
}
// the sheet: drawn in the page from the shots
const sheet = await page.evaluate(async (images) => {
  const bitmaps = await Promise.all(images.map((b64) => createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/png' }))));
  const w = 350, h = 450, cols = 3, rows = Math.ceil(bitmaps.length / cols);
  const c = new OffscreenCanvas(w * cols, h * rows);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  bitmaps.forEach((b, i) => g.drawImage(b, (i % cols) * w, Math.floor(i / cols) * h, w, h));
  const blob = await c.convertToBlob({ type: 'image/png' });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s);
}, files.map((f) => readFileSync(f).toString('base64')));
writeFileSync(`${prefix}_sheet.png`, Buffer.from(sheet, 'base64'));
await browser.close();
console.log(`written: ${files.length} shots and ${prefix}_sheet.png`);
