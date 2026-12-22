// Pictures of any moment, without waiting for it: node tools/look.mjs [--gl] [--q high] [--size 844x390] [--out folder] "<step>" "<step>" ...
// First `npm run serve`. Every step is JavaScript with `e` (see `hook` in src/main.ts): e.w the world, e.live(seconds, input | 'bot', cameraEvery),
// e.shot([camera], [target]). After each step one picture is saved. Time moves only in e.live, so a slow software renderer shows the same as a phone.
import { createRequire } from 'node:module';
import path from 'node:path';
const need = createRequire(import.meta.url); let pw; try { pw = need('playwright'); } catch { pw = createRequire('/opt/node22/lib/node_modules/')('playwright'); }
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : a.splice(i, 2)[1]; }, gl = a.includes('--gl') ? (a.splice(a.indexOf('--gl'), 1), 1) : 0;
const q = opt('--q', 'high'), [width, height] = opt('--size', '844x390').split('x').map(Number), out = path.resolve(opt('--out', '.'));
const b = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-unsafe-swiftshader', '--use-angle=vulkan', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--disable-vulkan-surface'] });
const p = await b.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true }); p.on('pageerror', (e) => { console.log('ERROR', e.message); process.exitCode = 1; }); p.on('console', (m) => { if (m.type() === 'error') { console.log('ERROR', m.text().slice(0, 600)); process.exitCode = 1; } });
await p.goto(`http://localhost:8791/?q=${q}&gl=${gl}&hook=1&seed=11`); await p.waitForFunction(() => document.title === 'ready', { timeout: 60000 }); console.log('WebGPU', await p.evaluate(() => window.enkaz.s.gpu));
for (const [i, s] of (a.length ? a : ['e.live(1)']).entries()) {
  const r = await p.evaluate(async (s) => { const e = window.enkaz, f = e.s.renderer.info; new Function('e', s)(e); e.draw(); await new Promise((r) => requestAnimationFrame(r)); f.autoReset = false; f.reset(); e.draw(); const t = { drawCalls: f.render.drawCalls, triangles: f.render.triangles }; f.autoReset = true; return { ...t, phase: e.w.phase, clock: +e.w.clock.toFixed(1), height: Math.round(e.w.monster.h) }; }, s);
  await p.waitForTimeout(200); await p.screenshot({ path: path.join(out, `look-${i}.png`), timeout: 60000 }); console.log(`look-${i}.png`, JSON.stringify(r));
}
await b.close();
