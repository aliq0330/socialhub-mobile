/**
 * What one picture of a venue has to send to the graphics card while somebody is in it: large pictures and new shaders, picture by picture. Many in one are a stop on a phone.
 *   node tools/live/stops.mjs <database> <dist> <folder for pictures> [venue]      (backend.mjs says how both are made; garments: node tools/files/serve.mjs, docs/ONLINE-FILES.md)
 * What comes before "the venue stands" (the one with more than 20 shaders) is behind the loading screen.
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';
const [database, dist, out, venue = 'cafe'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
try {
  const me = await app.person('Ali', LOOKS[0]);
  const p = await app.phone(me, `/world/create/${venue}`, { before: (page) => page.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype; const w = (window.__u = { now: 0, px: 0, prog: 0, log: [] });
    for (const n of ['texSubImage2D', 'texImage2D']) { const o = G[n]; G[n] = function (...a) { const s = a[a.length - 1]; if (s && !ArrayBuffer.isView(s) && s.width >= 256) { w.now += 1; w.px += s.width * s.height; } return o.apply(this, a); }; }
    const l = G.linkProgram; G.linkProgram = function (...a) { w.prog += 1; return l.apply(this, a); };
    const tick = () => { if (w.now || w.prog) w.log.push([Math.round(performance.now()), w.now, Math.round(w.px / 1e5) / 10, w.prog]); w.now = 0; w.px = 0; w.prog = 0; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }) });
  await p.getByRole('button', { name: 'Odayı aç' }).last().tap();
  await until(async () => p.getByLabel("Hareket joystick'i").first().isVisible(), 60_000);
  const t = await p.evaluate(() => performance.now());
  await sleep(18000);
  const log = await p.evaluate(() => window.__u.log);
  console.log('pictures of the view with uploads: [ms, pictures, Mpx, programs]; joystick seen at', Math.round(t)); console.log(JSON.stringify(log));
  console.log('most in one:', Math.max(...log.map((l) => l[1])), 'pictures,', Math.max(...log.map((l) => l[3])), 'programs');
  await app.shot(p, 'stops');
} catch (e) { console.log(e.stack); }
await app.stop();
