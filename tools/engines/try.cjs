/**
 * Opens the pages of the engine trial on this computer:  node tools/engines/try.cjs <folder for pictures> [web,godot] [--measure]
 * Pictures upright and sideways after the thumb has walked and jumped, draws and triangles of a picture, and with --measure the whole measurement. The speed seen here says nothing about a phone.
 */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const [, , out, ways = 'web,godot', ...more] = process.argv;
const root = path.join(__dirname, '../../public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((q, s) => {
  let f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { s.statusCode = 404; s.end(); return; }
  s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
  fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

const count = () => {
  const m = (globalThis.__m = { draws: 0, triangles: 0 });
  const gl = WebGL2RenderingContext.prototype;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const own = gl[n];
    gl[n] = function (...x) { m.draws += 1; if (x[0] === 4) m.triangles += ((n.startsWith('drawE') ? x[1] : x[2]) / 3) * (n.endsWith('Instanced') ? x[x.length - 1] : 1); return own.apply(this, x); };
  }
  const raf = requestAnimationFrame.bind(globalThis);
  const tick = () => { m.frames = (m.frames ?? 0) + 1; raf(tick); };
  raf(tick);
};
(async () => {
  await new Promise((r) => server.once('listening', r));
  const failed = [];
  for (const way of ways.split(',')) {
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await context.addInitScript(count);
    const page = await context.newPage();
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) { console.log(way, m.type(), m.text().slice(0, 300)); if (m.type() === 'error' && !/favicon/.test(m.text() + m.location().url)) failed.push(way); } });
    page.on('pageerror', (e) => { console.log(way, 'error', String(e).slice(0, 300)); failed.push(way); });
    const from = Date.now();
    await page.goto(`http://127.0.0.1:${server.address().port}/engines/${way}/`);
    await page.getByRole('button', { name: 'Ölç' }).waitFor({ timeout: 90_000 });
    console.log(way, 'opened in', Date.now() - from, 'ms');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(out, `${way}-up.png`) });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(1500);
    // the thumb pushes the stick forward, another finger jumps
    const before = await page.evaluate(() => globalThis.bench.state.y);
    await page.mouse.move(84, 302); await page.mouse.down(); await page.mouse.move(84, 250, { steps: 4 });
    const pushed = await page.evaluate(() => globalThis.bench.state.y);
    if (!(before === 0 && pushed < -0.9)) { console.log(way, 'the stick does not answer', before, pushed); failed.push(way); }
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(out, `${way}-side.png`) });
    await page.mouse.up();
    await page.evaluate(() => { globalThis.bench.state.auto = true; Object.assign(globalThis.__m, { draws: 0, triangles: 0, frames: 0 }); });
    await page.waitForTimeout(6000);
    const m = await page.evaluate(() => globalThis.__m);
    console.log(way, `${Math.round(m.draws / m.frames)} draws, ${Math.round(m.triangles / m.frames / 1000)}k triangles; canvas`, await page.evaluate(() => { const c = document.querySelector('canvas'); return `${c.width}x${c.height}`; }));
    await page.evaluate(() => { globalThis.bench.state.auto = false; });
    if (more.includes('--measure')) {
      await page.getByRole('button', { name: 'Ölç' }).click();
      const rows = await page.waitForFunction(() => globalThis.rows, null, { timeout: 90_000 }).then((h) => h.jsonValue());
      console.log(way, JSON.stringify(rows));
      await page.screenshot({ path: path.join(out, `${way}-table.png`) });
    }
    await browser.close();
  }
  server.close();
  if (failed.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
