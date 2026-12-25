/**
 * Sky builder, step 2: the reflection map of each circuit. three.js' own PMREM filter runs here (Chromium) instead of on the
 * phone, so no float render target is needed there: the result (CubeUV layout, 768 x 1024) is stored as colour / SCALE in
 * sRGB form, a normal JPEG the app loads with `mapping = CubeUVReflectionMapping` and `envMapIntensity = SCALE`.
 *
 * node tools/racing/build_env.mjs <dir with <id>_env.f32> <out dir>
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out] = process.argv.slice(2);
const html = `<script type="importmap">{"imports":{"three":"/three.js"}}</script><script type="module">
import * as T from 'three';
window.run = async (id, scale) => {
  const f = new Float32Array(await (await fetch('/' + id + '_env.f32')).arrayBuffer());
  const w = 1024, h = 512, d = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x) * 3, t = (y * w + x) * 4; d[t] = f[s]; d[t+1] = f[s+1]; d[t+2] = f[s+2]; d[t+3] = 1; }
  const tex = new T.DataTexture(d, w, h, T.RGBAFormat, T.FloatType); tex.mapping = T.EquirectangularReflectionMapping; tex.minFilter = tex.magFilter = T.LinearFilter; tex.needsUpdate = true;
  const r = new T.WebGLRenderer(); const g = new T.PMREMGenerator(r); const rt = g.fromEquirectangular(tex);
  const W = rt.width, H = rt.height, buf = new Uint16Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, buf);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d'); const im = ctx.createImageData(W, H);
  const enc = (v) => { v = Math.min(1, Math.max(0, v / scale)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
  for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) im.data[i*4+k] = Math.round(enc(T.DataUtils.fromHalfFloat(buf[i*4+k]))); im.data[i*4+3] = 255; }
  ctx.putImageData(im, 0, 0); // row 0 of the target is row 0 of the picture: the app loads it with flipY = false
  return { W, H, url: c.toDataURL('image/png') };
};
window.ready = true;
</script>`;
const server = createServer((q, s) => {
  if (q.url === '/') return s.setHeader('content-type', 'text/html'), s.end(html);
  if (q.url === '/three.js') return s.setHeader('content-type', 'text/javascript'), s.end(readFileSync(join(root, 'node_modules/three/build/three.module.js')));
  if (/^\/\w+_env\.f32$/.test(q.url)) return s.end(readFileSync(join(dir, q.url.slice(1))));
  s.statusCode = 404; s.end();
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage(); p.on('console', (m) => console.log(m.text())); p.on('pageerror', (e) => console.log(e.message));
await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction('window.ready');
for (const id of process.argv.slice(4).length ? process.argv.slice(4) : ['city', 'neo', 'coast', 'forest', 'canyon', 'desert']) {
  const r = await p.evaluate(([i, s]) => window.run(i, s), [id, 6]);
  writeFileSync(join(out, `${id}_env.png`), Buffer.from(r.url.split(',')[1], 'base64')); console.log(id, r.W, r.H);
}
await b.close(); server.close();
