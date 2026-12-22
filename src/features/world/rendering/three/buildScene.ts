import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { SceneSpec } from './sceneSpec';
import { lambertMaterial } from './threeShared';

export interface BuiltScene {
  group: THREE.Group;
  /** Geometries created here, to free when the scene is left. */
  owned: THREE.BufferGeometry[];
}

function boxGeometry(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

/**
 * The plain room (see `sceneSpec.ts`): floor, walls, blocks and chairs, one mesh per colour. Drawn only when a venue's dressed scene is missing or could not be read,
 * so a room can always be entered. Engine (x, z) maps to scene (x, -z).
 */
export function buildScene(spec: SceneSpec): BuiltScene {
  const group = new THREE.Group();
  const owned: THREE.BufferGeometry[] = [];
  const p = spec.palette;
  const add = (parts: THREE.BufferGeometry[], colour: string) => {
    if (parts.length === 0) return;
    const g = mergeGeometries(parts, false);
    for (const x of parts) x.dispose();
    if (!g) return;
    owned.push(g);
    group.add(new THREE.Mesh(g, lambertMaterial(colour)));
  };
  const { cx, cz, w, d } = spec.floor;
  add([boxGeometry(w, 0.1, d, cx, -0.05, -cz)], p.floor);
  // ground beyond the walls, so the world does not end in a void
  add([boxGeometry(w + 60, 0.1, d + 60, cx, -0.16, -cz)], spec.outdoor ? p.floor : p.wall);
  for (const role of ['wall', 'furniture', 'counter'] as const) {
    add(spec.boxes.filter((b) => b.role === role).map((b) => boxGeometry(b.w, b.h, b.d, b.cx, b.h / 2, -b.cz)), p[role]);
  }
  const chairs = spec.seats.flatMap((s) =>
    [boxGeometry(0.46, 0.06, 0.46, 0, 0.42, 0), boxGeometry(0.46, 0.46, 0.05, 0, 0.68, 0.23)].map((part) => part.rotateY(-s.rot).translate(s.x, 0, -s.z)),
  );
  add(chairs, p.seat);
  return { group, owned };
}
