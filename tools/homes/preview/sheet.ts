/** Contact sheets of the home collection (tools/homes/preview/run.cjs sheet). A plain look with three's own material: for judging shapes. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { parseGlb } from '../../../src/features/world/rendering/three/venue/glb';
import spec from '../collection.json';
import surfaces from '../surfaces.json';

const FLAT: Record<string, [number, number]> = { blackmetal: [0.45, 1], brass: [0.28, 1], chrome: [0.08, 1], paint: [0.5, 0], blackgloss: [0.06, 0], ceramic: [0.15, 0], plastic: [0.45, 0], mirror: [0.02, 1], glass: [0.05, 0], light: [0.5, 0], shade: [0.8, 0], screen: [0.1, 0], carpaint: [0.2, 0.3], wax: [0.5, 0], water: [0.05, 0], fire: [1, 0] };
const FALL: Record<string, string> = { jute: 'tweed', sheer: 'linen', hedge: 'grass', dirt: 'gravel' };
const tex = new Map<string, THREE.Texture>();
const load = (u: string, srgb: boolean) => {
  let t = tex.get(u);
  if (!t) {
    t = new THREE.TextureLoader().load(u);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    tex.set(u, t);
  }
  return t;
};
(window as never as Record<string, unknown>).sheet = async (dir: string, ids: string[], cols: number, view: number, lod: number, cell = 300) => {
  const rows = Math.ceil(ids.length / cols);
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(cols * cell, rows * cell);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.setScissorTest(true);
  const env = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
  const scenes: [THREE.Scene, THREE.Camera][] = [];
  for (const id of ids) {
    const s = new THREE.Scene();
    s.background = new THREE.Color('#d9d6d0');
    s.environment = env;
    const res = await fetch(`${dir}/models/${id}.glb`);
    if (res.ok) {
      const g = parseGlb(await res.arrayBuffer());
      const m = (spec as never as Record<string, { slots: Record<string, [string, string]> }>)[id]!;
      for (const p of g.meshes[lod] ?? g.meshes[0]!) {
        const [f, c] = m.slots[p.material]!;
        const su = FALL[f] ?? f;
        const surf = (surfaces as never as Record<string, { m: number }>)[su];
        const geo = new THREE.BufferGeometry();
        const k = (p.extras.s as number) / 65535 / (surf?.m ?? 1);
        geo.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(p.normal.filter((_, i) => p.normal.length / (p.position.length / 3) === 3 || i % 4 < 3), (v) => v / 127), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(p.uv, (v) => v * k), 2));
        const col = new Float32Array(p.position.length);
        const base = new THREE.Color(c);
        for (let i = 0; i < col.length / 3; i++) {
          const a = 0.25 + 0.75 * (p.color![i * 4]! / 255);
          col.set([base.r * a, base.g * a, base.b * a], i * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        geo.setIndex(new THREE.BufferAttribute(p.index, 1));
        const flat = FLAT[f];
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: flat?.[0] ?? 0.8, metalness: flat?.[1] ?? 0, side: THREE.DoubleSide, transparent: ['glass', 'water', 'sheer', 'fire'].includes(f), opacity: ['glass', 'water', 'sheer', 'fire'].includes(f) ? 0.45 : 1 });
        if (f === 'light' || f === 'shade') mat.emissive = base, mat.emissiveIntensity = 0.7;
        if (surf) {
          mat.map = load(`${dir}/surfaces/${su}_c.jpg`, true);
        }
        s.add(new THREE.Mesh(geo, mat));
      }
    }
    const sun = new THREE.DirectionalLight('#fff', 2);
    sun.position.set(2, 4, 3);
    s.add(sun);
    const box = new THREE.Box3().setFromObject(s);
    const c = box.getCenter(new THREE.Vector3());
    const R = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
    const cam = new THREE.PerspectiveCamera(26, 1, R * 0.1, R * 30);
    const d = [new THREE.Vector3(0.75, 0.5, 1), new THREE.Vector3(0, 0.15, 1), new THREE.Vector3(-0.6, 0.6, -1)][view]!.normalize();
    cam.position.copy(c).addScaledVector(d, R / Math.sin((13 * Math.PI) / 180));
    cam.lookAt(c);
    scenes.push([s, cam]);
  }
  await new Promise((ok) => setTimeout(ok, 1500));
  scenes.forEach(([s, cam], i) => {
    const x = (i % cols) * cell;
    const y = (rows - 1 - Math.floor(i / cols)) * cell;
    r.setViewport(x, y, cell, cell);
    r.setScissor(x, y, cell, cell);
    r.render(s, cam);
  });
  return r.domElement.toDataURL('image/jpeg', 0.88);
};
(window as never as Record<string, unknown>).ready = true;
