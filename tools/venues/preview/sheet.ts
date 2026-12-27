/** Contact sheet of converted models, drawn with the app's own venue shaders (tools/venues/preview/run.cjs). */
import * as THREE from 'three';
import { parseGlb } from '../../../src/features/world/rendering/three/venue/glb.ts';
import { buildProps } from '../../../src/features/world/rendering/three/venue/props.ts';
import { propMaterial, venueUniforms } from '../../../src/features/world/rendering/three/venue/shaders.ts';

const load = (url: string) =>
  new THREE.TextureLoader().loadAsync(url).then((t) => {
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    return t;
  });
const light = [1.0, 0.75, 1.25, 0.45, 1.1, 0.6]; // from +x -x +y -y +z -z
const bytes = light.flatMap((v) => Array(3).fill(Math.round(Math.sqrt(v / 4) * 255)));
const L = btoa(String.fromCharCode(...bytes));

async function sheet(dir: string, ids: string[], cols: number, view: number, lod: number): Promise<string> {
  const S = 220 * (cols <= 4 ? 2 : 1);
  const rows = Math.ceil(ids.length / cols);
  const canvas = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setSize(S, S);
  r.setClearColor('#aeb6c2');
  const out = document.createElement('canvas');
  out.width = cols * S;
  out.height = rows * (S + 30);
  const g = out.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, out.width, out.height);
  const u = venueUniforms();
  const env = new Uint8Array(4 * 64 * 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 64; x++) env.set([y < 12 ? 200 : 90, y < 12 ? 205 : 88, y < 12 ? 215 : 84, 255], (y * 64 + x) * 4);
  const et = new THREE.DataTexture(env, 64, 32);
  et.needsUpdate = true;
  u.uEnv.value = et;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!;
    const X = (i % cols) * S;
    const Y = Math.floor(i / cols) * (S + 30);
    let text = id;
    try {
      const file = parseGlb(await (await fetch(`${dir}/${id}.glb`)).arrayBuffer());
      const c = await load(`${dir}/${id}_c.jpg`);
      const x = file.extras as { nr?: boolean; rough?: number; size: number[] };
      const n = x.nr ? await load(`${dir}/${id}_n.jpg`) : null;
      const use = lod ? { ...file, meshes: [file.meshes[1]!] } : { ...file, meshes: [file.meshes[0]!] };
      const f = buildProps(use, { m: id, i: [0, 0, 0, 0, 1, 0], l: L }, (name) => propMaterial(u, { kind: name as 'solid', map: c, detail: n, rough: x.rough ?? 0.5, mirror: true, wind: false, corners: null }));
      const scene = new THREE.Scene();
      f.objects.forEach((o) => scene.add(o));
      const [w, h, d] = x.size as [number, number, number];
      const box = new THREE.Box3();
      for (const p of file.meshes[0]!) box.union(new THREE.Box3().setFromArray(p.position));
      const mid = box.getCenter(new THREE.Vector3());
      const R = Math.hypot(w, h, d) / 2;
      u.uEnvMin.value.set(-R * 5, -R * 5, -R * 5);
      u.uEnvMax.value.set(R * 5, R * 5, R * 5);
      const cam = new THREE.PerspectiveCamera(30, 1, R * 0.5, R * 12);
      const a = view === 0 ? 0.45 : view === 1 ? 0 : Math.PI;
      cam.position.set(mid.x + Math.sin(a) * R * 4, mid.y + R * (view ? 0.4 : 1.6), mid.z + Math.cos(a) * R * 4);
      cam.lookAt(mid);
      cam.updateMatrixWorld();
      f.sort([], cam.position, 1e9);
      r.render(scene, cam);
      const tris = file.meshes.map((m) => Math.round(m.reduce((s, p) => s + p.index.length / 3, 0)));
      text = `${id} ${tris.join('/')}\n${w}x${h}x${d} ${file.meshes[0]!.map((p) => p.material[0]).join('')}`;
      g.drawImage(canvas, X, Y);
      f.dispose();
      c.dispose();
      n?.dispose();
    } catch (e) {
      text += ` ERR ${e}`;
    }
    g.fillStyle = '#000';
    g.font = '12px sans-serif';
    text.split('\n').forEach((t, k) => g.fillText(t, X + 3, Y + S + 12 + k * 13));
  }
  r.dispose();
  return out.toDataURL('image/jpeg', 0.86);
}
Object.assign(window, { sheet, ready: true });
