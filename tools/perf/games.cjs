/**
 * How heavy the 3D games of the kit are, and whether one became heavier than it may be (docs/GAME-PERFORMANCE.md). Plays each as a guest against the
 * computer in a web build of the app:
 *   EXPO_PUBLIC_STORE_PICTURES=1 npx expo export -p web --output-dir <folder outside the repository>      (garments not deployed yet: docs/ONLINE-FILES.md)
 *   node tools/perf/games.cjs <folder> [games, or all] [auto,low] [--save]        drawing calls, triangles, memory of the pictures; compared with games.json
 *                                                                                 qualities also: verylow, medium, high, ultra, short (automatic after a memory warning)
 *   node tools/perf/games.cjs <folder> <game> <quality> --time [seconds]          JavaScript per picture, without the compiler (about how Hermes runs it)
 *   node tools/perf/games.cjs <folder> <game> <quality> --look <picture.png>      a picture of the game
 *   node tools/perf/games.cjs <folder> <game> <quality> --profile [seconds]       where the JavaScript of a picture goes, by function, and the WebGL calls by name
 *                                                                                 (build the folder with `npx expo export -p web --no-minify`, else the names are lost)
 * The first two never draw (counted, not painted). Times compare two versions on one computer; they are no phone's.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');

const LIMITS = path.join(__dirname, 'games.json');
const limits = JSON.parse(fs.readFileSync(LIMITS, 'utf8'));
/** Games with several arenas are measured in each of them: the setting that is tapped before the match (`balloons` alone = its first arena). */
const ARENAS = { dragon: 'Ejderha Geçidi', 'dragon+kraken': 'Kraken Koyu', 'dragon+clock': 'Saat Kulesi', 'dragon+temple': 'Yılan Tapınağı', hideseek: 'Eski Okul', 'hideseek+museum': 'Gece Müzesi', 'hideseek+toyshop': 'Oyuncakçı', starship: 'Uzay Gemisi', 'starship+polar': 'Kutup İstasyonu', 'starship+submarine': 'Denizaltı', headball: 'Mahalle Sahası', 'headball+roof': 'Çatı Katı', 'headball+winter': 'Kar Gecesi', 'headball+stadium': 'Stadyum', dodgeball: 'Spor Salonu', 'dodgeball+beach': 'Kumsal', 'dodgeball+roof': 'Çatı', 'dodgeball+ice': 'Buz Pisti', giantball: 'Neon Sokak', 'giantball+winter': 'Kış Meydanı', 'giantball+harbor': 'Liman', 'giantball+moon': 'Ay Üssü', hockey: 'Neon Salon', 'hockey+lake': 'Donmuş Göl', 'hockey+orbit': 'Yörünge', 'hockey+deep': 'Deniz Dibi', balloons: 'Gökyüzü Adaları', 'balloons+candy': 'Şeker Dünyası', 'balloons+pirate': 'Korsan Filosu', 'balloons+space': 'Uzay İstasyonu' };
/** So much more than what was written down is still the same game (another street, other people in the picture). */
const SLACK = 1.25;
const ROOM = { draws: 12, triangles: 15, pictures: 6 };

const [, , folder, which = 'all', levels = 'auto,low', ...more] = process.argv;
const has = (f) => more.includes(f) || levels === f;
const after = (f) => more[more.indexOf(f) + 1];
const games = which === 'all' ? Object.keys(limits) : which.split(',');
const qualities = levels.startsWith('--') ? ['auto', 'low'] : levels.split(',');
const [profile, look, save] = [has('--profile'), has('--look'), has('--save')];
const time = has('--time') || profile;
const seconds = Number((time && after(profile ? '--profile' : '--time')) || (look ? 1 : 3)) || 20;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm' };
const serve = () => http.createServer((q, s) => {
  let f = path.join(folder, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(folder, 'index.html');
  s.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream');
  fs.createReadStream(f).pipe(s);
}).listen(0, '127.0.0.1');

/** Runs in the page before the app: counts what is asked of the graphics chip. */
function count([game, quality, paint]) {
  let a = 7;
  Math.random = () => (a = (a * 1664525 + 1013904223) % 4294967296) / 4294967296;
  // "short": automatic, on a phone whose memory ran short lately (src/core/gl/shortMemory.ts)
  if (quality === 'short') localStorage.setItem('gl-short-memory.v1', String(Date.now()));
  localStorage.setItem(`games.${game}.options.v1`, JSON.stringify({ quality: quality === 'short' ? 'auto' : quality, /* okey is flat by default */ ...(game === 'okey' ? { tableView: 'deep' } : {}) }));
  const m = (globalThis.__m = { draws: 0, triangles: 0, frames: [], pictures: new Map() });
  const gl = WebGL2RenderingContext.prototype;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const own = gl[n];
    gl[n] = function (...x) {
      m.draws += 1;
      m.triangles += ((n.startsWith('drawE') ? x[1] : x[2]) / 3) * (n.endsWith('Instanced') ? x[x.length - 1] : 1);
      return paint ? own.apply(this, x) : undefined;
    };
  }
  // memory of the pictures: what is bound when it gets its size, until it is thrown away
  const bound = new WeakMap();
  const bind = gl.bindTexture;
  gl.bindTexture = function (to, t) { const b = bound.get(this) ?? {}; b[to] = t; bound.set(this, b); return bind.call(this, to, t); };
  const store = gl.texStorage2D;
  gl.texStorage2D = function (to, steps, format, w, h) {
    const wide = [this.RGBA16F].includes(format) ? 8 : [this.R8].includes(format) ? 1 : 4;
    const t = bound.get(this)?.[to];
    if (t) m.pictures.set(t, w * h * wide * (steps > 1 ? 4 / 3 : 1) * (to === this.TEXTURE_CUBE_MAP ? 6 : 1));
    return store.call(this, to, steps, format, w, h);
  };
  const link = gl.linkProgram;
  m.programs = [];
  gl.linkProgram = function (p) { m.programs.push([this, p]); return link.call(this, p); };
  const drop = gl.deleteTexture;
  gl.deleteTexture = function (t) { m.pictures.delete(t); return drop.call(this, t); };
  const raf = requestAnimationFrame.bind(globalThis);
  globalThis.requestAnimationFrame = (f) => raf((t) => {
    const from = performance.now();
    f(t);
    const ms = performance.now() - from;
    const last = m.frames[m.frames.length - 1];
    if (last?.[0] === t) last[1] += ms;
    else m.frames.push([t, ms]);
  });
}

/**
 * Makes the browser's graphics as poor as a phone's (expo-gl): there is no `gl.canvas`, and what expo-gl has not written throws. Without it a
 * mistake that stops every game on a phone passes here. The list: UNIMPL_NATIVE_METHOD in node_modules/expo-gl/common.
 */
const MISSING = fs.readdirSync(path.join(__dirname, '../../node_modules/expo-gl/common')).filter((f) => f.endsWith('.cpp'))
  .flatMap((f) => [...fs.readFileSync(path.join(__dirname, '../../node_modules/expo-gl/common', f), 'utf8').matchAll(/^UNIMPL_NATIVE_METHOD\((\w+)\)/gm)].map((x) => x[1]));
function likePhone(missing) {
  const gl = WebGL2RenderingContext.prototype;
  Object.defineProperty(gl, 'canvas', { get: () => undefined });
  for (const n of missing) if (n in gl) gl[n] = () => { throw new Error(`expo-gl has no ${n}`); };
}

/** Counts every WebGL call by its name: each one crosses from JavaScript to the phone's own code. */
function calls() {
  const gl = WebGL2RenderingContext.prototype;
  const c = (globalThis.__calls = {});
  for (const n of Object.getOwnPropertyNames(gl)) {
    const own = Object.getOwnPropertyDescriptor(gl, n).value;
    if (typeof own === 'function') gl[n] = function (...x) { c[n] = (c[n] ?? 0) + 1; return own.apply(this, x); };
  }
}

/** Own time by function, and time with everything it calls, in ms per picture. */
function report(p, frames) {
  const node = new Map(p.nodes.map((n) => [n.id, n]));
  const own = new Map();
  p.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + p.timeDeltas[i] / 1000));
  const up = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const nameOf = (n) => `${n.callFrame.functionName || '(anonymous)'}:${n.callFrame.lineNumber + 1}`;
  const self = new Map();
  const whole = new Map();
  for (const [id, ms] of own) {
    self.set(nameOf(node.get(id)), (self.get(nameOf(node.get(id))) ?? 0) + ms);
    const seen = new Set();
    for (let k = id; k !== undefined; k = up.get(k)) { const n = nameOf(node.get(k)); if (!seen.has(n)) { seen.add(n); whole.set(n, (whole.get(n) ?? 0) + ms); } }
  }
  const top = (m, k) => [...m].filter(([n]) => !/^\((idle|program|root)\)/.test(n)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([n, ms]) => `  ${(ms / frames).toFixed(2).padStart(6)}  ${n}`).join('\n');
  console.log(`own time, ms a picture\n${top(self, 28)}\nwith what it calls\n${top(whole, 60)}`);
}

async function measure(browser, base, entry, quality) {
  const game = entry.split('+')[0];
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, locale: 'tr-TR', deviceScaleFactor: look ? 2 : 1 });
  try {
    await context.addInitScript(count, [game, quality, look]);
    await context.addInitScript(likePhone, MISSING);
    if (profile) await context.addInitScript(calls);
    const page = await context.newPage();
    await page.goto(base, { timeout: 60_000 });
    await page.getByText('Hesapsız gez').click({ timeout: 60_000 });
    await page.waitForTimeout(1200);
    await page.evaluate((to) => { history.pushState({}, '', to); dispatchEvent(new PopStateEvent('popstate', { state: {} })); }, `/games/solo/${game}`);
    const start = page.getByRole('button', { name: /^(Başla|Oyna|Maçı başlat)/ }).last();
    if (ARENAS[entry]) { await start.waitFor({ timeout: 25_000 }); await page.getByText(ARENAS[entry], { exact: true }).last().click({ timeout: 25_000 }); }
    await start.click({ timeout: 25_000 });
    const from = Date.now();
    const seen = await page.waitForFunction(() => {
      const text = document.body.innerText;
      if (text.includes('Yeniden dene')) return text;
      return globalThis.__drawn?.scenes?.size && !text.includes('Sahne hazırlanıyor') ? 'ok' : null;
    }, null, { timeout: 75_000, polling: 250 }).then((h) => h.jsonValue());
    if (seen !== 'ok') throw new Error(`the game says: ${seen.split('\n').slice(0, seen.split('\n').indexOf('Yeniden dene')).slice(-2).join(' ')}`);
    const load = Date.now() - from;
    await page.waitForTimeout(look ? 7000 : profile ? 9000 : 2000);
    const cdp = profile ? await context.newCDPSession(page) : null;
    if (cdp) {
      await page.keyboard.down('KeyW');
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 400 });
      await page.evaluate(() => { for (const k of Object.keys(globalThis.__calls)) globalThis.__calls[k] = 0; });
      await cdp.send('Profiler.start');
    }
    await page.evaluate(() => { const m = globalThis.__m; m.draws = m.triangles = 0; m.frames.length = 0; });
    await page.waitForTimeout(seconds * 1000);
    if (cdp) {
      const { profile: p } = await cdp.send('Profiler.stop');
      const [n, by] = await page.evaluate(() => [globalThis.__m.frames.length, globalThis.__calls]);
      report(p, n);
      const list = Object.entries(by).map(([k, v]) => [k, v / n]).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]);
      console.log(`WebGL calls a picture: ${Math.round(list.reduce((x, [, v]) => x + v, 0))}\n  ${list.slice(0, 16).map(([k, v]) => `${k} ${Math.round(v)}`).join(', ')}`);
    }
    if (look) await page.screenshot({ path: after('--look') });
    const broken = await page.evaluate(() => globalThis.__m.programs.filter(([gl, p]) => gl.isProgram(p) && !gl.getProgramParameter(p, gl.LINK_STATUS)).map(([gl, p]) => gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join(' ').trim() || gl.getProgramInfoLog(p)));
    if (broken.length) throw new Error(`a shader does not work: ${broken[0].slice(0, 300)}`);
    return await page.evaluate((ms) => {
      const m = globalThis.__m;
      const times = m.frames.map((f) => f[1]).sort((x, y) => x - y);
      const info = globalThis.__drawn.renderer.info.render;
      const at = (k) => Math.round((times[Math.min(times.length - 1, Math.floor(times.length * k))] ?? 0) * 10) / 10;
      const drawn = m.draws > 0;
      return {
        // a table that stands still draws nothing in between: its last picture counts
        draws: Math.round(drawn ? m.draws / m.frames.length : info.calls),
        triangles: Math.round((drawn ? m.triangles / m.frames.length : info.triangles) / 1000),
        pictures: Math.round([...m.pictures.values()].reduce((x, y) => x + y, 0) / 1048576),
        load: ms, average: Math.round((times.reduce((x, y) => x + y, 0) / Math.max(1, times.length)) * 10) / 10, p50: at(0.5), p95: at(0.95), p99: at(0.99), longest: at(1),
      };
    }, load);
  } finally {
    await context.close();
  }
}

(async () => {
  const server = serve();
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const open = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', ...(time ? ['--js-flags=--jitless'] : [])] });
  const work = games.flatMap((g) => qualities.map((q) => [g, q]));
  const failed = [];
  // Times are only true alone; counting can be done side by side.
  await Promise.all(Array.from({ length: time || look ? 1 : 3 }, async () => {
    const browser = await open();
    for (let next = work.shift(); next; next = work.shift()) {
      const [game, quality] = next;
      try {
        const r = await measure(browser, base, game, quality).catch(() => measure(browser, base, game, quality));
        const most = limits[game]?.[quality];
        const over = most ? Object.keys(ROOM).filter((k) => r[k] > most[k] * SLACK + ROOM[k]) : [];
        console.log(game.padEnd(12), quality.padEnd(5), `${r.draws} draws ${r.triangles}k triangles ${r.pictures} MB pictures`, time ? `| ms avg ${r.average} p50 ${r.p50} p95 ${r.p95} p99 ${r.p99} longest ${r.longest} | opened in ${r.load}` : '', over.length ? `TOO HEAVY: ${over.map((k) => `${k} ${r[k]} (was ${most[k]})`).join(', ')}` : '');
        if (save) (limits[game] ??= {})[quality] = { draws: r.draws, triangles: r.triangles, pictures: r.pictures };
        else if (over.length) failed.push(`${game} ${quality}`);
      } catch (e) {
        console.log(game, quality, 'could not be measured:', String(e).split('\n')[0]);
        failed.push(`${game} ${quality}`);
      }
    }
    await browser.close();
  }));
  server.close();
  if (save) fs.writeFileSync(LIMITS, `{\n${Object.keys(limits).sort().map((g) => `  ${JSON.stringify(g)}: ${JSON.stringify(limits[g])}`).join(',\n')}\n}\n`);
  if (failed.length) { console.log(`\n${failed.length} failed: ${failed.join(', ')}`); process.exit(1); }
})();
