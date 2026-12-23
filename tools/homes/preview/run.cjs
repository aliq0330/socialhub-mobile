/** node tools/homes/preview/run.cjs sheet <assets/homes> <out.jpg> <view 0 three-quarter, 1 front, 2 back> <lod> <columns> id id ...
 *  node tools/homes/preview/run.cjs home <template> <out dir> <width> <height> <quality> name:{"eye":[x,y,z],"at":[x,y,z],"fov":50,"hour":17,"level":0,"walls":"auto"} ... */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const [, , kind, ...args] = process.argv;
(async () => {
  const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, `${kind}.ts`)], bundle: true, write: false, format: 'iife', loader: { '.json': 'json' } }).outputFiles[0].text;
  const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'application/octet-stream' };
  const srv = http.createServer((q, s) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') return s.setHeader('content-type', 'text/html'), s.end('<body style="margin:0;background:#000"><script src="/app.js"></script>');
    if (p === '/app.js') return s.end(js);
    const f = path.resolve(p);
    if (!fs.existsSync(f)) return (s.statusCode = 404), s.end();
    s.setHeader('content-type', types[path.extname(f)] ?? 'text/plain');
    fs.createReadStream(f).pipe(s);
  }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const url = `http://localhost:${srv.address().port}/`;
  if (kind === 'sheet') {
    const [dir, out, view, lod, cols, ...ids] = args;
    const pg = await b.newPage();
    pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log(m.text().slice(0, 600)));
    await pg.goto(url);
    await pg.waitForFunction('window.ready');
    const d = await pg.evaluate((a) => window.sheet(...a), [path.resolve(dir), ids, +cols, +view, +lod, +(process.env.CELL || 300)]);
    fs.writeFileSync(out, Buffer.from(d.split(',')[1], 'base64'));
  }
  if (kind === 'venue') {
    const [id, out, w, h, fov, ratio, quality, ...views] = args;
    const pg = await b.newPage();
    pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log(m.text().slice(0, 900)));
    pg.on('pageerror', (e) => console.log(String(e.stack).slice(0, 600)));
    await pg.goto(url);
    await pg.waitForFunction('window.ready');
    await pg.evaluate((a) => window.open_(...a), [path.resolve(__dirname, '../../../assets/venues'), id]);
    fs.mkdirSync(out, { recursive: true });
    for (const v of views) {
      const [name, nums] = v.split(':');
      const n = nums.split(',').map(Number);
      const s = await pg.evaluate((a) => window.shot(...a), [+w, +h, +fov, n.slice(0, 3), n.slice(3), +ratio, 12, quality]);
      fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(s.url.split(',')[1], 'base64'));
      console.log(name, 'calls', s.calls, 'triangles', s.tris);
    }
  }
  if (kind === 'home') {
    const [id, out, w, h, quality, ...views] = args;
    const pg = await b.newPage();
    pg.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/404|GPU stall|GL Driver/.test(m.text()) && console.log(m.text().slice(0, 1200)));
    pg.on('pageerror', (e) => console.log(String(e.stack).slice(0, 900)));
    await pg.goto(`${url}?assets=${encodeURIComponent(path.resolve(__dirname, '../../../assets'))}&debug=${encodeURIComponent(process.env.DEBUG || '')}`);
    await pg.waitForFunction('window.ready');
    await pg.evaluate((a) => window.start(...a), [id, +w, +h, quality]);
    fs.mkdirSync(out, { recursive: true });
    for (const v of views) {
      const i = v.indexOf(':');
      const s = await pg.evaluate((o) => window.shot(o), { fov: 50, frames: 3, ...JSON.parse(v.slice(i + 1)) });
      fs.writeFileSync(path.join(out, `${v.slice(0, i)}.jpg`), Buffer.from(s.url.split(',')[1], 'base64'));
      console.log(v.slice(0, i), 'calls', s.calls, 'furniture k tris', s.tris, 'ms', s.ms, 'gl', s.err);
    }
  }
  await b.close();
  srv.close();
})();
