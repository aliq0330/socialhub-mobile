/**
 * Does a game grow or become slower the longer it is played? Plays the 3D games as a guest against the computer in a web build of the app (made as for
 * `games.cjs`) and looks after a full clean-up of the memory at what is left.
 *   node tools/perf/soak.cjs <folder> <games> --open [times]     opens the game, plays a few seconds, leaves; again and again (default 8)
 *   node tools/perf/soak.cjs <folder> <games> --stay [minutes]   stays in it; a finished match starts again at once (default 30)
 * Fails when what stands at the end is more than a fifth above the first quarter and still climbing. It says nothing about the heat of a phone
 * or about iOS closing the app: docs/SOAK-TEST.md has the list for that.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const [, , folder, which, mode = '--open', amount] = process.argv;
if (!folder || !which || !['--open', '--stay'].includes(mode)) { console.error('soak.cjs <web build> <games> --open [times] | --stay [minutes]'); process.exit(2); }
const games = which.split(',');
const much = Number(amount) || (mode === '--open' ? 8 : 30);
const GROWTH = 1.2;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const serve = () => http.createServer((q, s) => {
  let f = path.join(folder, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(folder, 'index.html');
  s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
  fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

/** In the page before the app: counts what lives on the graphics chip, per context. Nothing is painted, so that the games run at their own speed. */
function count() {
  const m = (globalThis.__m = { frames: [], contexts: [], audio: [], timers: new Set() });
  const gl = WebGL2RenderingContext.prototype;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) gl[n] = () => undefined;
  const of = new WeakMap();
  const mine = (ctx) => {
    let c = of.get(ctx);
    if (!c) { of.set(ctx, (c = { Texture: 0, Buffer: 0, Program: 0, Framebuffer: 0, VertexArray: 0 })); m.contexts.push(new WeakRef(ctx)); }
    return c;
  };
  for (const kind of ['Texture', 'Buffer', 'Program', 'Framebuffer', 'VertexArray']) {
    const make = gl[`create${kind}`];
    const drop = gl[`delete${kind}`];
    gl[`create${kind}`] = function () { mine(this)[kind] += 1; return make.call(this); };
    gl[`delete${kind}`] = function (x) { if (x) mine(this)[kind] -= 1; return drop.call(this, x); };
  }
  m.living = () => {
    const all = m.contexts.map((w) => w.deref()).filter((c) => c && !c.isContextLost());
    const sum = { contexts: all.length, Texture: 0, Buffer: 0, Program: 0, Framebuffer: 0, VertexArray: 0 };
    for (const c of all) for (const [k, n] of Object.entries(of.get(c))) sum[k] += n;
    return sum;
  };
  const Audio = globalThis.AudioContext;
  if (Audio) globalThis.AudioContext = class extends Audio { constructor(...x) { super(...x); m.audio.push(new WeakRef(this)); } };
  const every = globalThis.setInterval, stop = globalThis.clearInterval;
  globalThis.setInterval = (...x) => { const id = every(...x); m.timers.add(id); return id; };
  globalThis.clearInterval = (id) => { m.timers.delete(id); return stop(id); };
  const raf = requestAnimationFrame.bind(globalThis);
  globalThis.requestAnimationFrame = (f) => raf((t) => { const from = performance.now(); f(t); m.frames.push(performance.now() - from); });
}

async function look(page, cdp) {
  const times = await page.evaluate(() => globalThis.__m.frames.splice(0).sort((x, y) => x - y));
  for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(150); }
  const has = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const gl = await page.evaluate(() => ({ ...globalThis.__m.living(), timers: globalThis.__m.timers.size, audio: globalThis.__m.audio.filter((w) => { const a = w.deref(); return a && a.state !== 'closed'; }).length }));
  const at = (k) => Math.round((times[Math.min(times.length - 1, Math.floor(times.length * k))] ?? 0) * 10) / 10;
  return { heap: Math.round(has.JSHeapUsedSize / 104857.6) / 10, nodes: has.Nodes, listeners: has.JSEventListeners, ...gl, frames: times.length, p50: at(0.5), p95: at(0.95) };
}

const START = /^(Başla|Oyna|Maçı başlat)/;
async function begin(page) {
  await page.getByRole('button', { name: START }).last().click({ timeout: 25_000 });
  await page.waitForFunction(() => globalThis.__drawn?.scenes?.size && !document.body.innerText.includes('Sahne hazırlanıyor'), null, { timeout: 90_000, polling: 250 });
}

async function soak(browser, base, game) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, locale: 'tr-TR' });
  const errors = [];
  const rows = [];
  try {
    await context.addInitScript(count);
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    page.on('dialog', (d) => d.accept());
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
    page.on('crash', () => errors.push('the page crashed'));
    await page.goto(base, { timeout: 60_000 });
    await page.getByText('Hesapsız gez').click({ timeout: 60_000 });
    await page.waitForTimeout(1200);
    await page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, `/games/solo/${game}`);
    const note = async (label) => { const r = await look(page, cdp); rows.push(r); console.log(game.padEnd(11), String(label).padEnd(7), JSON.stringify(r)); };
    if (mode === '--open') {
      for (let i = 1; i <= much; i++) {
        await begin(page);
        await page.waitForTimeout(2500);
        await page.getByRole('button', { name: 'Oyundan ayrıl' }).first().click({ timeout: 15_000 });
        await page.getByRole('button', { name: START }).last().waitFor({ timeout: 25_000 });
        await page.evaluate(() => { globalThis.__drawn = undefined; });
        await page.waitForTimeout(600);
        await note(`out ${i}`);
      }
    } else {
      await begin(page);
      let matches = 1;
      const from = Date.now();
      const parts = Math.max(8, Math.round(much));
      for (let i = 0; i <= parts; i++) {
        while (Date.now() - from < (i * much * 60_000) / parts) {
          const again = page.getByRole('button', { name: 'Tekrar oyna' });
          if (await again.isVisible().catch(() => false)) { await again.click(); matches += 1; }
          await page.waitForTimeout(1000);
        }
        await note(`${((i * much) / parts).toFixed(1)}m x${matches}`);
      }
    }
  } catch (e) {
    errors.push(String(e).split('\n')[0]);
  } finally {
    await context.close();
  }
  // The first look still carries what is loaded once and kept.
  const quarter = Math.max(2, Math.ceil(rows.length / 4));
  const middle = (list, k) => list.map((r) => r[k]).sort((x, y) => x - y)[Math.floor(list.length / 2)];
  const grown = ['heap', 'nodes', 'listeners', 'contexts', 'Texture', 'Buffer', 'Program', 'Framebuffer', 'VertexArray', 'timers', 'audio', 'p95'].filter((k) => {
    const [first, half, last] = [middle(rows.slice(1, 1 + quarter), k), middle(rows.slice(Math.floor(rows.length / 2), Math.floor(rows.length / 2) + quarter), k), middle(rows.slice(-quarter), k)];
    return last > first * GROWTH && last > half && last - first > (k === 'p95' ? 3 : 1);
  });
  const ok = !errors.length && !grown.length && rows.length > 3;
  console.log(`== ${game}: ${ok ? 'steady' : 'LOOK AT IT'}${grown.length ? ` | grows: ${grown.join(', ')}` : ''}${errors.length ? ` | errors (${errors.length}): ${[...new Set(errors)].slice(0, 3).join(' / ')}` : ''}`);
  return ok;
}

(async () => {
  const server = serve();
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const work = [...games];
  let bad = 0;
  await Promise.all(Array.from({ length: Math.min(3, games.length) }, async () => {
    const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
    for (let g = work.shift(); g; g = work.shift()) if (!(await soak(browser, base, g))) bad += 1;
    await browser.close();
  }));
  server.close();
  process.exit(bad ? 1 : 0);
})();
