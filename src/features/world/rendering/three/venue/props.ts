import * as THREE from 'three';

import { bytesOf, type GlbFile } from './glb.ts';
import type { PropBatch } from './sceneFile.ts';

/**
 * All copies of one model in a venue: one instanced mesh per level of detail and material. Every few frames the copies are sorted into "near" (full mesh),
 * "far" (light mesh) and "not in the picture" (not drawn at all), so a hall with hundreds of chairs costs two draw calls and only the triangles that are seen.
 */
export interface PropField {
  objects: THREE.InstancedMesh[];
  count: number;
  /** Picks the copies to draw. `reach` is where the light mesh takes over (metres, for a piece one metre in size). */
  sort(planes: readonly THREE.Plane[], eye: THREE.Vector3, reach: number): void;
  triangles(): number;
  dispose(): void;
}

const LIGHTS = 6;

export function buildProps(file: GlbFile, batch: PropBatch, material: (name: string) => THREE.Material): PropField {
  const n = Math.floor(batch.i.length / 6);
  const bytes = bytesOf(batch.l);
  const fine = batch.v !== undefined;
  /** Corners of the whole model: the light of one piece is this long. */
  const corners = file.meshes[0]!.reduce((s, p) => s + p.position.length / 3, 0);
  const matrices = new Float32Array(n * 16);
  const centre = new Float32Array(n * 3);
  const radius = new Float32Array(n);
  const box = new THREE.Box3();
  for (const p of file.meshes[0]!) box.union(new THREE.Box3().setFromArray(p.position));
  const mid = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  const c = new THREE.Vector3();
  for (let k = 0; k < n; k++) {
    const [x, y, z, ry, s, rx] = batch.i.slice(k * 6, k * 6 + 6) as [number, number, number, number, number, number];
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, 0)), new THREE.Vector3(s, s, s));
    m.toArray(matrices, k * 16);
    c.copy(mid).applyMatrix4(m).toArray(centre, k * 3);
    radius[k] = r * s;
  }

  const levels = file.meshes.map((prims) =>
    prims.map((p, part) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3, true));
      g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2, true));
      g.setAttribute('aData', new THREE.BufferAttribute(p.color!, 4, true));
      g.setIndex(new THREE.BufferAttribute(p.index, 1));
      if (fine) {
        const first = prims.slice(0, part).reduce((s, x) => s + x.position.length / 3, 0);
        g.setAttribute('aCorner', new THREE.BufferAttribute(Float32Array.from({ length: p.position.length / 3 }, (_, i) => first + i), 1));
        g.setAttribute('aFrom', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      } else for (let l = 0; l < LIGHTS; l++) g.setAttribute(`aL${l}`, new THREE.InstancedBufferAttribute(new Uint8Array(n * 3), 3, true));
      const mesh = new THREE.InstancedMesh(g, material(p.material), n);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.count = 0;
      mesh.userData.part = p.material;
      mesh.renderOrder = p.material === 'glass' ? 5 : 0;
      return mesh;
    }),
  );
  const objects = levels.flat();
  /** Which copies each level holds now; the buffers are only sent again when this changes. */
  const shown = levels.map(() => '');

  const fill = (level: number, list: number[]) => {
    const key = list.join();
    if (key === shown[level]) return;
    shown[level] = key;
    for (const mesh of levels[level]!) {
      mesh.count = list.length;
      const to = mesh.instanceMatrix.array as Float32Array;
      list.forEach((k, j) => to.set(matrices.subarray(k * 16, k * 16 + 16), j * 16));
      mesh.instanceMatrix.needsUpdate = true;
      if (fine) {
        const a = mesh.geometry.getAttribute('aFrom') as THREE.InstancedBufferAttribute;
        list.forEach((k, j) => ((a.array as Float32Array)[j] = batch.v! + k * corners));
        a.needsUpdate = true;
      } else for (let l = 0; l < LIGHTS; l++) {
        const a = mesh.geometry.getAttribute(`aL${l}`) as THREE.InstancedBufferAttribute;
        const arr = a.array as Uint8Array;
        list.forEach((k, j) => {
          for (let ch = 0; ch < 3; ch++) arr[j * 3 + ch] = bytes[k * 18 + l * 3 + ch] ?? 128;
        });
        a.needsUpdate = true;
      }
    }
  };

  return {
    objects,
    count: n,
    sort(planes, eye, reach) {
      const lists: number[][] = levels.map(() => []);
      for (let k = 0; k < n; k++) {
        const x = centre[k * 3]!;
        const y = centre[k * 3 + 1]!;
        const z = centre[k * 3 + 2]!;
        const rad = radius[k]!;
        let inside = true;
        for (const p of planes) {
          if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -rad) {
            inside = false;
            break;
          }
        }
        if (!inside) continue;
        const d = Math.hypot(eye.x - x, eye.y - y, eye.z - z);
        // a piece smaller than about three pixels is not worth drawing
        if (rad / Math.max(d, 0.1) < 0.0035) continue;
        const far = d > reach * Math.min(2.6, Math.max(0.35, rad * 1.6));
        lists[far ? lists.length - 1 : 0]!.push(k);
      }
      lists.forEach((l, i) => fill(i, l));
    },
    triangles: () => objects.reduce((s, o) => s + (o.count * (o.geometry.index?.count ?? 0)) / 3, 0),
    dispose() {
      for (const o of objects) {
        o.geometry.dispose();
        o.dispose();
      }
    },
  };
}
