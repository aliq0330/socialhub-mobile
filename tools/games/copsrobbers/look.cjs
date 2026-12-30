/**
 * Pictures of Hırsız Polis from fixed places at a fixed moment, to compare two versions of its look side by side:
 *   EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <folder outside the repository>
 *   node tools/games/copsrobbers/look.cjs <folder> <out folder> [quality=ultra] [day=golden] [air=clear] [views=wide,street,low,play] [seconds=0]
 * A guest plays against the computer; the clock of the page belongs to this script (33 ms a picture), so the same second looks the same every time.
 * FILM=<seconds> makes <out>/film.mp4 instead: 24 pictures a second, each the mean of 16 moments of a half-open shutter (true blur of movement; about 20 minutes, needs ffmpeg).
 * With `seconds` the match runs on and `play` is saved every half second (<out>/run_00.png ...). Prints drawing calls and triangles a picture. It is no phone: no frame rate.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');

const [, , folder, out, quality = 'ultra', day = 'golden', air = 'clear', names = 'wide,street,low,play', seconds = '0'] = process.argv;
const WORDS = { golden: 'Akşamüstü', noon: 'Öğlen', night: 'Gece', clear: 'Açık', rain: 'Yağmur (yer kaygan)', snow: 'Kar (ayak izi kalır)', fog: 'Sis' };
/** Three fixed places (the skill's step 0) and the player's own camera. */
const FILM = Number(process.env.FILM ?? 0);
const SIZE = FILM ? { width: 960, height: 540 } : { width: 1280, height: 720 };
const VIEWS = {
  wide: { pos: [14.1, 13, 14], at: [-2, 1, -1], fov: 54 },
  street: { pos: [19.5, 1.75, 2.2], at: [-2, 1.7, -0.6], fov: 55 },
  low: { pos: [6.5, 0.42, 4.6], at: [-6, 1.5, -2.6], fov: 58 },
  wall: { pos: [9.5, 1.7, 1.2], at: [4.5, 1.9, -7.5], fov: 50 },
  back: { pos: [-19, 1.75, -2.2], at: [2, 1.6, 0.8], fov: 55 },
  play: null,
};
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };

function before([q]) {
  let a = 7;
  Math.random = () => (a = (a * 1664525 + 1013904223) % 4294967296) / 4294967296;
  localStorage.setItem('games.copsrobbers.options.v1', JSON.stringify({ quality: q, resolution: '100', fps: 'max' }));
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, o) { return get.call(this, kind, { ...o, preserveDrawingBuffer: true }); };
  // the clock: the browser's own until `hold`, then 33 ms for every picture that is asked for with `go`
  const own = { now: performance.now.bind(performance), date: Date.now.bind(Date), raf: requestAnimationFrame.bind(globalThis) };
  const c = (globalThis.__clock = { held: false, at: 0, zero: 0, go: 0, drawn: 0 });
  c.hold = () => { c.at = own.now(); c.zero = own.date() - c.at; c.held = true; };
  performance.now = () => (c.held ? c.at : own.now());
  Date.now = () => (c.held ? Math.round(c.zero + c.at) : own.date());
  let last = 0;
  globalThis.requestAnimationFrame = (f) => own.raf(function wait(t) {
    if (!c.held) return void f(t);
    if (c.go <= 0 && last !== t) return void own.raf(wait);
    if (last !== t) { last = t; c.go -= 1; c.at += c.step ?? (c.still ? 14.5 : 33.3); c.drawn += 1; }
    f(c.at);
  });
  const link = WebGL2RenderingContext.prototype.linkProgram;
  const programs = (globalThis.__programs = []);
  WebGL2RenderingContext.prototype.linkProgram = function (p) { programs.push([this, p]); return link.call(this, p); };
  const m = (globalThis.__m = { draws: 0, triangles: 0 });
  const gl = WebGL2RenderingContext.prototype;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const draw = gl[n];
    gl[n] = function (...x) { m.draws += 1; m.triangles += ((n.startsWith('drawE') ? x[1] : x[2]) / 3) * (n.endsWith('Instanced') ? x[x.length - 1] : 1); return c.blind ? undefined : draw.apply(this, x); };
  }
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = http.createServer((q, s) => {
    let f = path.join(folder, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(folder, 'index.html');
    s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
    fs.createReadStream(f).pipe(s);
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await (await browser.newContext({ viewport: SIZE, locale: 'tr-TR' })).newPage();
    page.on('console', (x) => { if (x.type() === 'error' && /THREE|shader|GLSL/i.test(x.text())) console.log(x.text().slice(0, 1500)); });
    page.on('pageerror', (e) => console.log('page:', String(e).slice(0, 300)));
    await page.addInitScript(before, [quality]);
    await page.goto(`http://127.0.0.1:${server.address().port}`, { timeout: 60_000 });
    await page.getByText('Hesapsız gez').click({ timeout: 60_000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { history.pushState({}, '', '/games/solo/copsrobbers'); dispatchEvent(new PopStateEvent('popstate', { state: {} })); });
    const start = page.getByRole('button', { name: /^(Başla|Oyna|Maçı başlat)/ }).last();
    await start.waitFor({ timeout: 25_000 });
    for (const w of [WORDS[day], WORDS[air]]) await page.getByText(w, { exact: true }).first().click({ timeout: 10_000 });
    await start.click();
    await page.waitForFunction(() => globalThis.__drawn?.scenes?.size && !document.body.innerText.includes('Sahne hazırlanıyor'), null, { timeout: 150_000, polling: 250 });
    await page.evaluate(() => {
      const d = globalThis.__drawn;
      const [scene, camera] = [...d.scenes.entries()].at(-1);
      const render = d.renderer.render;
      d.renderer.render = function (s, c) {
        const v = globalThis.__view;
        if (s === scene && c === camera && v) { c.position.set(...v.pos); c.up.set(0, 1, 0); c.lookAt(...v.at); c.fov = v.fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }
        return render.call(this, s, c);
      };
      globalThis.__clock.hold();
    });
    if (process.env.SHOT) await page.screenshot({ path: path.join(out, 'page.png') });
    const run = async (n, still) => { const t = await page.evaluate(([k, s]) => { const c = globalThis.__clock; c.still = s; const to = c.drawn + k; c.go = k; return to; }, [n, still]); await page.waitForFunction((x) => globalThis.__clock.drawn >= x, t, { timeout: 300_000, polling: 50 }); };
    const save = async (name) => {
      const url = await page.evaluate(() => globalThis.__drawn.renderer.domElement.toDataURL('image/png'));
      fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    };
    // PATCH: a file run in the page with (scene, renderer), to try a change of a shader without another build
    if (process.env.PATCH) console.log(await page.evaluate((code) => { const d = globalThis.__drawn; return new Function('scene', 'renderer', code)([...d.scenes.keys()].at(-1), d.renderer); }, fs.readFileSync(process.env.PATCH, 'utf8')));
    await page.evaluate(() => { globalThis.__clock.blind = true; });
    await run(Number(process.env.WARM ?? 230), false);
    await page.evaluate(() => { globalThis.__clock.blind = false; }); // the opening is over, everybody runs
    for (const x of await page.evaluate(() => globalThis.__programs.filter(([gl, p]) => gl.isProgram(p) && !gl.getProgramParameter(p, gl.LINK_STATUS)).map(([gl, p]) => gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(' ').trim() || gl.getProgramInfoLog(p)))) console.log('SHADER', x.slice(0, 900));
    if (FILM) {
      const frames = Math.round(FILM * 24);
      for (let i = 0; i < frames; i += 1) {
        const k = i / frames;
        const url = await page.evaluate(async ([x, w, h]) => {
          const c = globalThis.__clock; const gl = globalThis.__drawn.renderer.domElement;
          globalThis.__view = { pos: [x, 1.75, -2.0], at: [x + 20, 1.6, 0.8], fov: 55 };
          const on = async (n, step, each) => { for (let j = 0; j < n; j += 1) { const to = c.drawn + 1; c.step = step; c.go = 1; while (c.drawn < to) await new Promise((f) => setTimeout(f, 2)); await new Promise((f) => setTimeout(f, 0)); each?.(); } };
          c.blind = true; await on(1, 1000 / 48); c.blind = false;
          const flat = Object.assign(document.createElement('canvas'), { width: w, height: h }); const d = flat.getContext('2d', { willReadFrequently: true }); const sum = new Float32Array(w * h * 4);
          // light adds up before the curve of the screen (2.2), not after it
          await on(16, 1000 / 48 / 16, () => { d.drawImage(gl, 0, 0, w, h); const p = d.getImageData(0, 0, w, h).data; for (let a = 0; a < p.length; a += 1) sum[a] += (p[a] / 255) ** 2.2; });
          const all = d.createImageData(w, h); for (let a = 0; a < sum.length; a += 1) all.data[a] = a % 4 === 3 ? 255 : (sum[a] / 16) ** (1 / 2.2) * 255 + 0.5;
          d.putImageData(all, 0, 0); return flat.toDataURL('image/png');
        }, [-19 + 3.5 * k, SIZE.width, SIZE.height]);
        fs.writeFileSync(path.join(out, `film_${String(i).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      }
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '24', '-i', path.join(out, 'film_%04d.png'), '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(out, 'film.mp4')]);
      return;
    }
    for (const name of names.split(',').filter(Boolean)) {
      await page.evaluate((v) => { globalThis.__view = v; }, VIEWS[name]);
      await run(quality === 'ultra' ? 9 : 3, true); // the street in the windows needs six pictures
      await page.evaluate(() => { globalThis.__m.draws = globalThis.__m.triangles = 0; });
      const from = Date.now();
      await run(3, true);
      const ms = (Date.now() - from) / 3;
      const m = await page.evaluate(() => globalThis.__m);
      console.log(name.padEnd(7), `${Math.round(m.draws / 3)} draws`, `${Math.round(m.triangles / 3000)}k triangles`, `${Math.round(ms)} ms (software)`);
      await save(name);
    }
    if (process.env.SHOT) await page.screenshot({ path: path.join(out, 'after.png') });
    await page.evaluate(() => { globalThis.__view = null; });
    for (let i = 0; i < Number(seconds) * 2; i += 1) { await page.evaluate(() => { globalThis.__clock.blind = true; }); await run(13, false); await page.evaluate(() => { globalThis.__clock.blind = false; }); await run(2, false); await save(`run_${String(i).padStart(2, '0')}`); }
  } finally { await browser.close(); server.close(); }
})();
