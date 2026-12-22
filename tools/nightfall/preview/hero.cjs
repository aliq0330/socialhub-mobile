/**
 * The NIGHTFALL menu scene over time, in headless Chromium: the four soldiers have to stand the same at every second.
 *   node tools/nightfall/preview/hero.cjs <out dir> <width> <height> <seconds between two pictures> <pictures>
 * assets/nightfall/hero.jpg is one picture of 1000 x 860 (`... 1000 860 0.6 1`).
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { bundle, serve } = require('./serve.cjs');

(async () => {
  const [out, w, h, gap, count] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const srv = serve(http, await bundle(path.join(__dirname, 'hero.page.ts')));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: +w, height: +h } });
  pg.on('pageerror', (e) => console.log(String(e.stack).slice(0, 900)));
  await pg.goto(`http://localhost:${srv.address().port}/`);
  await pg.waitForFunction('window.ready');
  await pg.evaluate((a) => window.start(...a), [+w, +h]);
  for (let i = 0; i < +count; i++) {
    const url = await pg.evaluate((s) => window.play(s), +gap);
    fs.writeFileSync(path.join(out, `hero-${i}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await b.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
