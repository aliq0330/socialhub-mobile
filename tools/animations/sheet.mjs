/**
 * Contact sheet of clips on a model, to look at them before they go into the app:
 *   node tools/animations/sheet.mjs <body.glb> <clips.glb> <out folder> [--only a,b] [--frames 8] [--per 10] [--sex female]
 * Headless Chromium draws every clip at equal steps of its length, one row per clip.
 */
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [body, clips, out, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf(`--${n}`); return i < 0 ? d : rest[i + 1]; };
const root = resolve(import.meta.dirname, '../..');
const page = `<!doctype html><body style="margin:0"><script type="importmap">{"imports":{"three":"/m/three/build/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from '/m/three/examples/jsm/loaders/GLTFLoader.js';
const L = new GLTFLoader();
const [b, c] = await Promise.all([L.loadAsync('/body'), L.loadAsync('/clips')]);
const W = 150, H = 190, F = ${Number(opt('frames', 8))};
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
document.body.append(r.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe5ee');
scene.add(b.scene, new THREE.HemisphereLight('#fff', '#667', 2.2));
const sun = new THREE.DirectionalLight('#fff', 2); sun.position.set(2, 4, 3); scene.add(sun);
scene.add(new THREE.GridHelper(6, 12, '#889', '#aab'));
let skin; b.scene.traverse((n) => { if (n.isSkinnedMesh) { n.frustumCulled = false; skin = n; if (!n.material.map) n.material = new THREE.MeshStandardMaterial({ color: '#d79a72', roughness: 0.8 }); } });
let hips; b.scene.traverse((n) => { if (!hips && /Hips$/.test(n.name)) hips = n; });
let hc; c.scene.traverse((n) => { if (!hc && /Hips$/.test(n.name)) hc = n; });
const ratio = hips.position.y / hc.position.y;
const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 30);
const top = new THREE.Box3().setFromObject(b.scene).max.y;
cam.position.set(2.2 * top / 1.9, 1.25 * top / 1.9, 4.3 * top / 1.9); cam.lookAt(0, 0.5 * top, 0);
window.names = c.animations.map((a) => a.name);
window.draw = (list) => {
  r.setPixelRatio(1); r.setSize(W * F, H * list.length); r.setScissorTest(true);
  const info = [];
  list.forEach((name, row) => {
    const clip = c.animations.find((a) => a.name === name).clone();
    if (ratio !== 1 && !name.endsWith('.f')) for (const t of clip.tracks) if (/Hips\\.position$/.test(t.name)) t.values = t.values.map((v) => v * ratio);
    const m = new THREE.AnimationMixer(b.scene); m.clipAction(clip).play();
    for (let f = 0; f < F; f += 1) {
      m.setTime((clip.duration * f) / F + 1e-4); b.scene.updateMatrixWorld(true); skin.skeleton.update();
      const y = H * (list.length - 1 - row);
      r.setViewport(f * W, y, W, H); r.setScissor(f * W, y, W, H); r.render(scene, cam);
    }
    info.push([name, clip.duration.toFixed(2)]); m.stopAllAction(); m.uncacheRoot(b.scene);
  });
  return info;
};
window.ready = true;
</script>`;
const files = { '/body': resolve(body), '/clips': resolve(clips) };
const server = createServer((q, s) => {
  const u = q.url.split('?')[0];
  if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(page); }
  try {
    const f = files[u] ?? (u.startsWith('/m/') ? join(root, 'node_modules', u.slice(3)) : null);
    if (u.endsWith('.js')) s.setHeader('content-type', 'text/javascript');
    s.end(readFileSync(f));
  } catch { s.statusCode = 404; s.end(); }
}).listen(0);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await browser.newPage();
p.on('pageerror', (e) => console.error(String(e)));
await p.goto(`http://localhost:${server.address().port}/`);
await p.waitForFunction('window.ready', null, { timeout: 60000 });
const names = opt('only') ? opt('only').split(',') : await p.evaluate('window.names');
mkdirSync(out, { recursive: true });
const per = Number(opt('per', 10));
for (let i = 0; i < names.length; i += per) {
  const list = names.slice(i, i + per);
  const info = await p.evaluate((l) => window.draw(l), list);
  writeFileSync(join(out, `sheet_${String(i / per).padStart(2, '0')}.png`), await p.locator('canvas').screenshot());
  console.log(`sheet_${i / per}:`, info.map((x) => x.join(' ')).join(' | '));
}
await browser.close();
server.close();
