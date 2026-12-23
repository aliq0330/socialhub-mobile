/** The home builder's picture with the app's own renderer: turning, moving a thing, moving a wall (tools/perf/run.cjs home). */
import * as THREE from 'three';

import { TEMPLATES } from '../../src/features/homes/engine/templates/index';
import * as edit from '../../src/features/homes/engine/edit';
import type { HomeDoc } from '../../src/features/homes/engine/types';
import { HomeRenderer } from '../../src/features/homes/rendering/homeRenderer';
import type { HomeAssets } from '../../src/features/homes/rendering/assets';
import { parseGlb } from '../../src/features/world/rendering/three/venue/glb';
import { pictures } from './pictures';

const assets: HomeAssets = {
  async model(set, id) {
    const r = await fetch(`/assets/${set}/models/${id}.glb`);
    if (!r.ok) throw new Error(id);
    return parseGlb(await r.arrayBuffer());
  },
  async picture(set, name, tile, mipmaps) {
    const r = await fetch(`/assets/${set}/${name}`);
    if (!r.ok) return null;
    const t = await new THREE.TextureLoader().loadAsync(URL.createObjectURL(await r.blob()));
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = mipmaps;
    t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    return t;
  },
};
const mid = (l: number[]) => +([...l].sort((p, q) => p - q)[l.length >> 1] ?? 0).toFixed(1);

(window as never as Record<string, unknown>).start = async (_width: number, _height: number, w: number, h: number, quality: 'low' | 'medium' | 'high', id: string, gpu: boolean) => {
  const { three, finish } = pictures(w, h);
  const home = new HomeRenderer(three, quality, assets, w, h);
  let doc: HomeDoc = TEMPLATES.find((t) => t.id === id)!.make();
  const t0 = performance.now();
  home.setDoc(doc);
  home.finishMoves();
  const open = performance.now() - t0;
  home.setView({ level: 0, walls: 'auto' });
  let yaw = 0.6;
  let now = 1000;
  const frame = (moving: boolean, hidden = false) => {
    now += 33;
    const far = 20;
    home.camera.fov = 42;
    home.camera.position.set(Math.sin(yaw) * far * 0.65, far * 0.75, Math.cos(yaw) * far * 0.65);
    home.camera.lookAt(0, 0, 0);
    return home.render({ now, dt: 0.033, width: w, height: h, moving, hidden });
  };
  for (let i = 0; i < 4000 && (home.field.loading > 0 || home.progress() < 0.98); i++) {
    frame(false, true);
    if (i % 4 === 0) finish();
    await new Promise((r) => setTimeout(r, 2));
  }
  for (let i = 0; i < 400 && home.busy(); i++) frame(false, true);
  finish();
  const out: Record<string, unknown> = { open: Math.round(open), pieces: doc.items.length };
  const run = (name: string, n: number, step: (i: number) => void, moving: boolean) => {
    const js: number[] = [], chip: number[] = [];
    let calls = 0, triangles = 0, drawn = 0;
    for (let i = 0; i < n; i++) {
      three.info.reset();
      const a = performance.now();
      step(i);
      if (frame(moving)) drawn++;
      js.push(performance.now() - a);
      if (gpu) { finish(); chip.push(performance.now() - a); }
      calls += three.info.render.calls / n;
      triangles += three.info.render.triangles / n;
    }
    out[name] = gpu ? { chip: mid(chip) } : { js: mid(js), worst: +Math.max(...js).toFixed(1), calls: Math.round(calls), kTriangles: Math.round(triangles / 1000), drawn: `${drawn}/${n}` };
  };
  three.info.autoReset = false;
  const n = gpu ? 6 : 30;
  run('turn', n, () => (yaw += 0.02), false);
  const item = doc.items.find((i) => i.l === 0 && i.k.includes('sofa')) ?? doc.items[0]!;
  const start = doc;
  run('dragThing', n, (i) => home.setDoc((doc = edit.move(start, [item.id], (i + 1) * 0.02, 0)), undefined, true), false);
  for (let i = 0; i < 400 && home.busy(); i++) frame(false, true);
  const wall = start.walls.find((x) => x.k === 'wall' && x.l === 0)!;
  run('dragWall', gpu ? 4 : 12, (i) => home.setDoc((doc = edit.refit(edit.moveWall(start, wall.id, (i + 1) * 0.05, (i + 1) * 0.05))), undefined, true), false);
  home.setDoc(doc);
  run('letGo', gpu ? 4 : 12, () => {}, false);
  for (let i = 0; i < 400 && home.busy(); i++) frame(false, true);
  run('still', n * 3, () => {}, false);
  return out;
};
