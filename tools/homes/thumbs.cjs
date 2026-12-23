/** Draws the small pictures of the home builder's lists into assets/homes/thumbs (then: node tools/packs.mjs).
 *  node tools/homes/thumbs.cjs [part/of] [only this name ...]     e.g. `1/3` draws a third of them, so that three can run side by side */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const { execFileSync } = require('child_process');

const OUT = process.env.OUT || path.resolve(__dirname, '../../assets/homes/thumbs');
const ASSETS = path.resolve(__dirname, '../../assets');
const args = process.argv.slice(2);
const [part, of] = /^\d+\/\d+$/.test(args[0] ?? '') ? args.shift().split('/').map(Number) : [1, 1];
(async () => {
  const js = esbuild.buildSync({ entryPoints: [path.join(__dirname, 'preview/thumbs.ts')], bundle: true, write: false, format: 'iife', loader: { '.json': 'json' } }).outputFiles[0].text;
  const types = { '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'application/octet-stream' };
  const srv = http.createServer((q, s) => {
    const p = decodeURIComponent(q.url.split('?')[0]);
    if (p === '/') return s.setHeader('content-type', 'text/html'), s.end('<body style="margin:0"><script src="/app.js"></script>');
    if (p === '/app.js') return s.end(js);
    const f = path.resolve(p);
    if (!f.startsWith(ASSETS) || !fs.existsSync(f)) return (s.statusCode = 404), s.end();
    s.setHeader('content-type', types[path.extname(f)] ?? 'text/plain');
    fs.createReadStream(f).pipe(s);
  }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  fs.mkdirSync(OUT, { recursive: true });
  const pages = {};
  const page = async (size, quality) => {
    const key = `${size}`;
    if (!pages[key]) {
      const pg = await b.newPage();
      pg.on('pageerror', (e) => console.log(String(e.stack).slice(0, 600)));
      await pg.goto(`http://localhost:${srv.address().port}/?assets=${encodeURIComponent(ASSETS)}`);
      await pg.waitForFunction('window.ready');
      await pg.evaluate((a) => window.start(...a), ['empty', size, size === 720 ? 560 : size, quality]);
      pages[key] = pg;
    }
    return pages[key];
  };
  const all = await (await page(340, 'medium')).evaluate(() => window.names());
  const names = args.length ? all.filter((n) => args.includes(n)) : all.filter((_, i) => i % of === part - 1);
  for (const n of names) {
    const file = path.join(OUT, `${n}.jpg`);
    if (!args.length && !process.env.AGAIN && fs.existsSync(file)) continue;
    const big = n[0] === 't';
    const s = await (await page(big ? 720 : 340, big ? 'high' : 'medium')).evaluate((x) => window.thumb(x), n);
    const raw = path.join(OUT, `.${n}.raw.jpg`);
    fs.writeFileSync(raw, Buffer.from(s.url.split(',')[1], 'base64'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', big ? 'scale=600:-1:flags=lanczos' : n[0] === 's' ? 'scale=200:-1:flags=lanczos' : 'scale=260:-1:flags=lanczos', '-q:v', big ? '4' : '5', '-map_metadata', '-1', '-fflags', '+bitexact', file]);
    fs.unlinkSync(raw);
    console.log(n, s.ms, 'ms');
  }
  await b.close();
  srv.close();
})();
