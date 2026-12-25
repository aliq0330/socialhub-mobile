/* global racing -- made by page.ts, in the browser */
/**
 * Pictures and numbers of a circuit without a phone (SwiftShader draws it on the processor: the speed says nothing about a phone).
 *   node tools/racing/preview/run.cjs <out dir> <track id> <level> [844x390] <what>...
 * what: `120` the car at 120 m · `120n` with nitro · `120:close` with a camera · `free:s,lat,up,ahead[,aimLat,aimUp]` · `lap:40` calls and triangles round the lap · `mem` · `tour` all worlds in one renderer, what stays in memory
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
const esbuild = require('esbuild');

const [, , out, track, level, size = '844x390', ...what] = process.argv;
const root = path.resolve(__dirname, '../../..');
const [w, h] = size.split('x').map(Number);
const stubs = {
  name: 'stubs',
  setup(b) {
    b.onResolve({ filter: /^(react-native|@\/core\/packs)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onResolve({ filter: /^@\// }, (a) => b.resolve('./' + a.path.slice(2), { resolveDir: path.join(root, 'src'), kind: a.kind }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({
      contents: a.path === 'react-native' ? `export const Platform = { OS: 'web' };`
        : `export const RACING_PACKS = {}; export const packedBytes = async (_, f) => { const r = await fetch('/assets/racing/' + f); if (!r.ok) throw new Error(f); return r.arrayBuffer(); };
           export const packedPicture = async (_, f) => ({ uri: '/assets/racing/' + f, release() {} });`,
      loader: 'js',
    }));
  },
};
(async () => {
  const js = (await esbuild.build({ entryPoints: [path.join(__dirname, 'page.ts')], bundle: true, write: false, format: 'iife', plugins: [stubs], define: { __DEV__: 'false' } })).outputFiles[0].text;
  const srv = http.createServer((q, s) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') return s.setHeader('content-type', 'text/html'), s.end('<body style="margin:0"><script src="/app.js"></script>');
    if (p === '/app.js') return s.setHeader('content-type', 'text/javascript; charset=utf-8'), s.end(js);
    const f = path.join(root, path.normalize(p));
    if (!p.startsWith('/assets/') || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
    fs.createReadStream(f).pipe(s);
  }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    fs.mkdirSync(out, { recursive: true });
    const page = await b.newPage();
    page.setDefaultTimeout(300000);
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !/GPU stall|favicon/.test(m.text()) && console.log(m.text().slice(0, 1500)));
    page.on('pageerror', (e) => console.log(String(e.stack).slice(0, 900)));
    await page.goto(`http://localhost:${srv.address().port}/`);
    console.log(track, level, JSON.stringify(await page.evaluate((a) => racing.open(...a), [track, level, w, h])));
    for (const x of what) {
      if (x === 'mem') { console.log('after dispose', JSON.stringify(await page.evaluate(() => racing.drop()))); break; }
      if (x === 'tour') { console.log('tour', JSON.stringify(await page.evaluate((l) => racing.tour(l), level.split('@')[0]), null, 1)); break; }
      if (x.startsWith('lap:')) { console.log('lap', JSON.stringify(await page.evaluate((n) => racing.lap(n), Number(x.slice(4))))); continue; }
      const [s, mode] = x.split(':');
      const r = x.startsWith('free:') ? await page.evaluate((a) => racing.free(...a), x.slice(5).split(',').map(Number)) : await page.evaluate((a) => racing.shot(...a), [parseFloat(s), 1.2, s.endsWith('n'), mode]);
      const f = path.join(out, `${track}_${level}_${x.replace(/[^\w.-]/g, '_')}.jpg`);
      fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64'));
      console.log(path.basename(f), r.calls, 'calls', r.triangles, 'triangles');
    }
  } finally {
    await b.close();
    srv.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
