/**
 * What a venue asks of the graphics card in the real app, one person alone in it or with up to three others: memory of the pictures (now and at most), draw calls, triangles, shader programs.
 *   node tools/live/weight.mjs <database> <dist> <folder for pictures> <venue,venue> [quality setting] [others]      (backend.mjs says how both are made)
 * Counts are exact; how fast a phone is cannot be measured here.
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, venues = 'cafe,nightclub', quality = 'verylow', others = '0'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });

/** Runs in the page before the app: every texture's size, every draw. */
function count() {
  const w = (window.__w = { live: 0, peak: 0, of: {}, draws: 0, tris: 0, frames: 0, programs: 0, buffers: 0 });
  const G = WebGL2RenderingContext.prototype;
  const size = new WeakMap();
  const wrap = (name, f) => { const o = G[name]; G[name] = function (...a) { f.call(this, a); return o.apply(this, a); }; };
  const bound = (gl, t) => gl.getParameter(t === gl.TEXTURE_2D ? gl.TEXTURE_BINDING_2D : gl.TEXTURE_BINDING_CUBE_MAP);
  const put = (gl, target, width, height, mips) => {
    if (target !== gl.TEXTURE_2D) return;
    const t = bound(gl, target);
    if (!t) return;
    const now = Math.round(width * height * 4 * (mips ? 1.333 : 1));
    const was = size.get(t);
    if (was) { w.live -= was[0]; w.of[was[1]] -= 1; }
    const k = `${width}x${height}`;
    size.set(t, [now, k]); w.live += now; w.of[k] = (w.of[k] || 0) + 1; w.peak = Math.max(w.peak, w.live);
  };
  wrap('texStorage2D', function (a) { put(this, a[0], a[3], a[4], a[1] > 1); });
  wrap('texImage2D', function (a) { if (a[1] === 0) (a.length >= 9 ? put(this, a[0], a[3], a[4], false) : put(this, a[0], a[5]?.width ?? 0, a[5]?.height ?? 0, false)); });
  wrap('deleteTexture', function (a) { const s = a[0] && size.get(a[0]); if (s) { w.live -= s[0]; w.of[s[1]] -= 1; size.delete(a[0]); } });
  wrap('drawElements', (a) => { w.draws += 1; w.tris += a[1] / 3; });
  wrap('drawArrays', (a) => { w.draws += 1; w.tris += a[2] / 3; });
  wrap('drawElementsInstanced', (a) => { w.draws += 1; w.tris += (a[1] / 3) * a[4]; });
  wrap('linkProgram', () => { w.programs += 1; });
  wrap('bufferData', (a) => { w.buffers += typeof a[1] === 'number' ? a[1] : (a[1]?.byteLength ?? 0); });
  wrap('clear', () => { w.frames += 1; });
}
/** Where the time of JavaScript goes (own time and with what it calls), in a browser without its compiler: about how Hermes runs it. Only for comparing. */
async function profile(p) {
  const c = await p.context().newCDPSession(p);
  await c.send('Profiler.enable');
  const f0 = await p.evaluate(() => window.__w.frames);
  await c.send('Profiler.start');
  await sleep(8000);
  const { profile: r } = await c.send('Profiler.stop');
  const frames = Math.max(1, (await p.evaluate(() => window.__w.frames)) - f0);
  const by = new Map(r.nodes.map((n) => [n.id, n]));
  const own = new Map();
  r.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + r.timeDeltas[i]));
  const total = new Map();
  const walk = (n, open) => {
    const k = n.callFrame.functionName || `(${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber})`;
    let t = own.get(n.id) ?? 0;
    const inner = open.has(k) ? open : new Set([...open, k]);
    for (const x of n.children ?? []) t += walk(by.get(x), inner);
    if (!open.has(k)) total.set(k, (total.get(k) ?? 0) + t);
    return t;
  };
  walk(r.nodes[0], new Set());
  console.log(`    ${frames} pictures; ms of JavaScript per picture:`);
  console.log('    ', [...total].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, t]) => `${k} ${(t / 1000 / frames).toFixed(1)}`).join(' | '));
}
try {
  for (const venue of venues.split(',')) {
    const me = await app.person('Ali', LOOKS[0]);
    const p = await app.phone(me, `/world/create/${venue}`, { before: async (page) => { await page.addInitScript(count); await page.addInitScript((q) => localStorage.setItem('socialhub.settings.v1', JSON.stringify({ state: { graphicsQuality: q }, version: 0 })), quality); } });
    await p.getByRole('button', { name: 'Odayı aç' }).last().tap();
    await until(async () => (await p.evaluate(() => window.__w.live)) > 5e6, 60_000);
    console.log('  opened');
    const guests = [];
    if (Number(others)) {
      const rid = JSON.parse(await app.db.admin(`select to_json(room_id) from public.room_participants where user_id = '${me}' and left_at is null;`));
      for (let i = 0; i < Number(others); i += 1) { const id = await app.person(['Ece', 'Mert', 'Can'][i], LOOKS[(i + 1) % LOOKS.length]); guests.push(await app.phone(id, `/world/join/${rid}?v=${venue}`, { before: (page) => page.addInitScript(() => localStorage.setItem('socialhub.settings.v1', JSON.stringify({ state: { graphicsQuality: 'verylow' }, version: 0 }))) })); }
    }
    let last = -1;
    // until nothing new has come for a while
    for (let i = 0, same = 0; i < 14 && same < 3; i += 1) { await sleep(2000); const n = await p.evaluate(() => window.__w.live); same = n === last ? same + 1 : 0; last = n; if (process.env.TALK) console.log('  ', Math.round(n / 1048576), 'MB', await p.evaluate(() => window.__w.frames)); }
    const a = await p.evaluate(() => ({ ...window.__w, of: { ...window.__w.of } }));
    await sleep(4000);
    const b = await p.evaluate(() => ({ ...window.__w }));
    if (process.env.JITLESS) await profile(p);
    const f = Math.max(1, b.frames - a.frames);
    const mb = (n) => Math.round(n / 1048576);
    console.log(`${venue} ${quality}: pictures ${mb(b.live)} MB (at most ${mb(b.peak)}), buffers ${mb(b.buffers)} MB, ${Math.round((b.draws - a.draws) / f)} draws, ${Math.round((b.tris - a.tris) / f / 1000)}k triangles, ${b.programs} programs`);
    console.log('   ', Object.entries(a.of).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${n}x ${k}`).join(', '));
    await app.shot(p, `weight-${venue}-${quality}`);
    for (const g of guests) await g.context().close();
    await p.context().close();
  }
} catch (e) { app.check('no error', false, e.stack); }
await app.stop();
