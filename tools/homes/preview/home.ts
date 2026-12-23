/** Pictures of whole homes with the app's own renderer (tools/homes/preview/run.cjs home). */
import * as THREE from 'three';
import type { HomeAssets } from '../../../src/features/homes/rendering/assets';
import { HomeRenderer, type HomeView } from '../../../src/features/homes/rendering/homeRenderer';
import { TEMPLATES } from '../../../src/features/homes/engine/templates/index';
import { parseGlb } from '../../../src/features/world/rendering/three/venue/glb';
import { PIECES } from '../../../src/features/homes/engine/catalog';

const root = new URLSearchParams(location.search).get('assets') ?? '';
const assets: HomeAssets = {
  async model(set, id) {
    const r = await fetch(`${root}/${set}/models/${id}.glb`);
    if (!r.ok) throw new Error(id);
    return parseGlb(await r.arrayBuffer());
  },
  async picture(set, name, tile, mipmaps) {
    const r = await fetch(`${root}/${set}/${name}`);
    if (!r.ok) return null;
    const url = URL.createObjectURL(await r.blob());
    const t = await new THREE.TextureLoader().loadAsync(url);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.generateMipmaps = mipmaps;
    t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    t.anisotropy = 4;
    return t;
  },
};
let home: HomeRenderer | null = null;
let three: THREE.WebGLRenderer;
const w = window as never as Record<string, unknown>;
w.start = async (template: string, width: number, height: number, quality: 'low' | 'medium' | 'high') => {
  three = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  three.setSize(width, height);
  document.body.appendChild(three.domElement);
  three.debug.onShaderError = (gl, _p, v, f) => {
    for (const s of [v, f] as WebGLShader[]) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) ?? '';
      const line = Number(/0:(\d+)/.exec(log)?.[1] ?? 1);
      console.error(log.slice(0, 500), gl.getShaderSource(s)!.split('\n').slice(line - 2, line + 1).join('\n'));
    }
  };
  home = new HomeRenderer(three, quality, assets, width, height);
  w.home = home;
  // DEBUG='vec3(s.ao)' shows one ingredient instead of the light
  const debug = new URLSearchParams(location.search).get('debug');
  if (debug) for (const m of (home as never as { materials: { all: THREE.ShaderMaterial[] } }).materials.all) m.fragmentShader = m.fragmentShader.replace('gl_FragColor = shown(marked(col, f), depth);', `gl_FragColor = shown(${debug}, depth);`);
  home.setDoc(TEMPLATES.find((t) => t.id === template)!.make());
};
w.shot = async (o: { hour?: number; level?: number | null; walls?: HomeView['walls']; eye: number[]; at: number[]; fov: number; frames: number; open?: string; off?: boolean }) => {
  const h = home!;
  const doc = (h as never as { doc: import('../../../src/features/homes/engine/types').HomeDoc }).doc;
  let next = o.hour === undefined ? doc : { ...doc, env: { ...doc.env, hour: o.hour } };
  if (o.off !== undefined) next = { ...next, items: next.items.map((i) => (PIECES[i.k]!.light ? { ...i, on: !o.off } : i)) };
  h.setDoc(next);
  if (o.open === 'all') h.setOpen(new Set(doc.openings.map((x) => x.id)));
  h.setView({ level: o.level ?? null, walls: o.walls ?? 'up' });
  h.camera.position.set(...(o.eye as [number, number, number]));
  h.camera.fov = o.fov;
  h.camera.lookAt(...(o.at as [number, number, number]));
  h.finishMoves();
  const size = three.getSize(new THREE.Vector2());
  const t0 = performance.now();
  while (((h.field.loading > 0) || !(h as never as { book: { idle(): boolean } }).book.idle()) && performance.now() - t0 < 60000) {
    (h as never as { book: { step(r: THREE.WebGLRenderer): boolean } }).book.step(three) && h.field.rewrite();
    (h as never as { writeBuilding(): void }).writeBuilding();
    await new Promise((r) => setTimeout(r, 5));
  }
  const gi = (h as never as { gi: { settled(): boolean; step(r: THREE.WebGLRenderer): void } }).gi;
  h.render({ now: 5000, dt: 1, width: size.x, height: size.y, moving: false });
  while (!gi.settled()) gi.step(three);
  for (let i = 0; i < o.frames; i++) h.render({ now: 5000, dt: 1, width: size.x, height: size.y, moving: false });
  const url = three.domElement.toDataURL('image/jpeg', 0.92);
  return { url, calls: three.info.render.calls, tris: Math.round(h.field.triangles() / 1000), ms: Math.round(performance.now() - t0), err: three.getContext().getError() };
};
w.ready = true;
