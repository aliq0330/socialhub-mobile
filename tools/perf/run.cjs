/**
 * What a picture of the map or of the home builder costs, without a phone (docs/MOBILE-3D-PERFORMANCE.md):
 *   node tools/perf/run.cjs <map|home> <low|medium|high> [js|gpu] [points 390x844] [pixels per point] [islands | template]
 * `js`: JavaScript only, in a browser without its compiler (`--jitless`), which is about how Hermes runs it: compare numbers with each other, they are no phone's.
 * `gpu`: the whole picture on a graphics card worked out by the processor (SwiftShader): the same, only for comparing.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
const esbuild = require('esbuild');

const [, , kind = 'map', quality = 'medium', mode = 'js', points = '390x844', ratio = '1.5', what] = process.argv;
const root = path.resolve(__dirname, '../..');
const [w, h] = points.split('x').map(Number);
(async () => {
  const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, `${kind}.ts`)], bundle: true, write: false, format: 'iife', loader: { '.json': 'json' } }).outputFiles[0].text;
  const srv = http.createServer((q, s) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') return s.setHeader('content-type', 'text/html'), s.end('<body><script src="/app.js"></script>');
    if (p === '/app.js') return s.end(js);
    const f = path.join(root, path.normalize(p));
    if (!p.startsWith('/assets/') || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
    fs.createReadStream(f).pipe(s);
  }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(mode === 'js' ? ['--js-flags=--jitless'] : [])] });
  try {
    const page = await b.newPage();
    page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log(m.text().slice(0, 900)));
    page.on('pageerror', (e) => console.log(String(e.stack).slice(0, 700)));
    await page.goto(`http://localhost:${srv.address().port}/`);
    const out = await page.evaluate((a) => window.start(...a), [w, h, Math.round(w * ratio), Math.round(h * ratio), quality, kind === 'map' ? Number(what || 2) : what || 'villa', mode === 'gpu']);
    console.log(kind, quality, mode, `${points}@${ratio}`);
    for (const [k, v] of Object.entries(out)) console.log('  ', k, JSON.stringify(v));
  } finally {
    await b.close();
    srv.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
