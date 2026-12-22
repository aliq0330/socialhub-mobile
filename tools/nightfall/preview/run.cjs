/**
 * Pictures of a NIGHTFALL map as the game draws it, in headless Chromium (software GL: for looking, not for measuring speed).
 *   node tools/nightfall/preview/run.cjs <map> <out dir> <width> <height> <preset> name:x,y,z,yaw,pitch[,fov] ...   (degrees; yaw 0 looks north, 90 west)
 * `name:top` draws the map from straight above. `--people` puts four soldiers in front of every eye.
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const people = process.argv.includes('--people');
const [map, out, w, h, preset, ...views] = process.argv.slice(2).filter((a) => a !== '--people');
const stub = {
  name: 'stub',
  setup(b) {
    b.onResolve({ filter: /^(expo-asset|react-native)$/ }, (a) => ({ path: a.path, namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({
      contents: a.path === 'react-native' ? 'export const Platform = { OS: "web" };' : 'export const Asset = { fromModule: (m) => ({ downloadAsync: async () => {}, localUri: m, uri: m }) };',
      loader: 'js',
    }));
    b.onLoad({ filter: /\.(glb|jpg|png|m4a)$/ }, (a) => ({ contents: `module.exports = ${JSON.stringify(a.path)};`, loader: 'js' }));
  },
};
(async () => {
  const js = esbuild.buildSync ? (await esbuild.build({ entryPoints: [path.join(__dirname, 'page.ts')], bundle: true, write: false, format: 'iife', plugins: [stub], define: { __DEV__: 'true' } })).outputFiles[0].text : '';
  const srv = http
    .createServer((q, s) => {
      const p = decodeURIComponent(q.url.split('?')[0]);
      if (p === '/') return s.setHeader('content-type', 'text/html'), s.end('<body style="margin:0;background:#000"><script src="/app.js"></script>');
      if (p === '/app.js') return s.setHeader('content-type', 'text/javascript; charset=utf-8'), s.end(js);
      if (!fs.existsSync(p)) return (s.statusCode = 404), s.end();
      s.setHeader('content-type', { '.jpg': 'image/jpeg', '.png': 'image/png' }[path.extname(p)] ?? 'application/octet-stream');
      fs.createReadStream(p).pipe(s);
    })
    .listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: +w, height: +h } });
  pg.on('console', (m) => /error|warn/.test(m.type()) && !/GPU stall|404/.test(m.text()) && console.log(m.type(), m.text().slice(0, 1500)));
  pg.on('pageerror', (e) => console.log(String(e.stack).slice(0, 900)));
  await pg.goto(`http://localhost:${srv.address().port}/`);
  await pg.waitForFunction('window.ready');
  await pg.evaluate((a) => window.start(...a), [map, +w, +h, preset, people]);
  fs.mkdirSync(out, { recursive: true });
  for (const v of views) {
    const [name, nums] = v.split(':');
    const s = await pg.evaluate((a) => window.shot(a), nums === 'top' ? null : nums.split(',').map(Number));
    fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(s.url.split(',')[1], 'base64'));
    console.log(name, 'calls', s.calls, 'triangles', s.tris);
  }
  await b.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
