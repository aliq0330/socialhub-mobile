import * as THREE from 'three';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import type { Car } from '../engine/body';
import { CARS } from '../engine/field';

import { CASTS } from '../../../kit/stage/castShadow';
import { MIRRORED } from './street';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODEL = packed('giantball', 'cars.glb');
const PAINT = packed('giantball', 'cars.jpg');
const KINDS = ['falcon_s', 'nomad_x', 'pulse_e'] as const;
const COATS = ['#FFFFFF', '#FFD9D0', '#CFE4FF', '#FFF0C4', '#D6FFE6'] as const;

/** What is thrown about in the other places (`places.py`), with its light in its picture. */
export interface Thing { geometry: THREE.BufferGeometry; material: THREE.Material; tone: THREE.Color }

/** The parked cars: three models in one picture, thrown about by the ball. */
export async function loadCars(scene: THREE.Scene, lightAt: (x: number, z: number, out: THREE.Color) => THREE.Color, thing?: Thing) {
  const loaded = thing ? null : await Promise.all([loadModel(MODEL), loadPicture(PAINT)]);
  const mat = thing?.material ?? new THREE.MeshPhongMaterial({ map: loaded![1], shininess: 70, specular: '#8A90A8' });
  const kinds: readonly string[] = thing ? ['thing'] : KINDS; // i18n-ignore: name in the model
  const of = CARS.map((_, i) => i % kinds.length);
  const meshes = kinds.map((k, n) => { const m = new THREE.InstancedMesh(thing?.geometry ?? meshGeometry(loaded![0], k), mat, of.filter((x) => x === n).length); m.frustumCulled = false; m.layers.enable(MIRRORED); m.layers.enable(CASTS); scene.add(m); return m; });
  const slot = of.map((n, i) => of.slice(0, i).filter((x) => x === n).length);
  const now = CARS.map(([x, z, r]) => ({ x, y: 0, z, r, roll: 0 }));
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const c = new THREE.Color();
  const coat = new THREE.Color();
  return {
    update(dt: number, cars: readonly Car[] | null) {
      now.forEach((q, i) => {
        const s = cars?.[i];
        if (s) {
          const jump = Math.abs(s[0] - q.x) + Math.abs(s[2] - q.z) > 9;
          const k = jump ? 1 : 1 - Math.exp(-dt * 16);
          q.x += (s[0] - q.x) * k; q.y += (s[1] - q.y) * k; q.z += (s[2] - q.z) * k; q.r = jump ? s[3] : q.r + (s[3] - q.r) * k;
          if (jump) q.roll = 0;
          // over and over in the air, back on its wheels on the ground
          if (q.y > 0.35) q.roll += dt * (3.2 + Math.min(5, Math.abs(s[7])));
          else { const full = Math.round(q.roll / (Math.PI * 2)) * Math.PI * 2; q.roll += (full - q.roll) * (1 - Math.exp(-dt * 7)); }
        }
        o.position.set(q.x, q.y + Math.abs(Math.sin(q.roll)) * 0.75 + (1 - Math.cos(q.roll)) * 0.7, q.z);
        o.rotation.set(0, q.r, q.roll);
        o.updateMatrix();
        const m = meshes[of[i]!]!;
        m.setMatrixAt(slot[i]!, o.matrix);
        if (thing) { m.setColorAt(slot[i]!, c.copy(thing.tone)); return; }
        lightAt(q.x, q.z, c).multiplyScalar(0.75).addScalar(0.28);
        m.setColorAt(slot[i]!, c.multiply(coat.set(COATS[(i * 2) % COATS.length]!)));
      });
      for (const m of meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    },
  };
}
