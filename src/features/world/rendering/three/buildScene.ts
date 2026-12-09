import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Side, SceneSpec } from './sceneSpec';
import { basicMaterial, geo, lambertMaterial } from './threeShared';

export interface BuiltScene {
  group: THREE.Group;
  /** Geometries created here (merged), to free when the scene is left. Shared ones are not listed. */
  owned: THREE.BufferGeometry[];
  /** The four outer walls, so the camera can cut away the ones between it and the player. */
  outerWalls: Partial<Record<Side, THREE.Mesh>>;
}

/**
 * Hides the outer walls the camera is on the far side of, so standing against a wall never leaves you staring at it.
 * Engine coordinates in: the camera position as (x, z) world metres.
 */
export function cutAwayWalls(built: BuiltScene, bounds: { minX: number; maxX: number; minZ: number; maxZ: number }, camX: number, camZ: number): void {
  const m = 0.45;
  const set = (side: Side, visible: boolean) => {
    const mesh = built.outerWalls[side];
    if (mesh) mesh.visible = visible;
  };
  set('south', camZ >= bounds.minZ + m);
  set('north', camZ <= bounds.maxZ - m);
  set('west', camX >= bounds.minX + m);
  set('east', camX <= bounds.maxX - m);
}

function boxGeometry(w: number, h: number, d: number, x: number, y: number, z: number, rotY = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotY) g.rotateY(rotY);
  g.translate(x, y, z);
  return g;
}

function merged(parts: THREE.BufferGeometry[], owned: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const g = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (g) owned.push(g);
  return g;
}

/**
 * Builds a venue from its layout. Walls, tables and chairs are merged into one mesh per material, so a whole venue
 * costs a handful of draw calls regardless of how many boxes it has. Engine (x, z) maps to scene (x, -z).
 */
export function buildScene(spec: SceneSpec): BuiltScene {
  const group = new THREE.Group();
  const owned: THREE.BufferGeometry[] = [];
  const p = spec.palette;

  const floor = new THREE.Mesh(geo.box, lambertMaterial(p.floor));
  floor.scale.set(spec.floor.w, 0.1, spec.floor.d);
  floor.position.set(spec.floor.cx, -0.05, -spec.floor.cz);
  group.add(floor);

  // Ground beyond the walls, so the world does not end in a void.
  const apron = new THREE.Mesh(geo.box, lambertMaterial(spec.outdoor ? p.floor : p.wall));
  apron.scale.set(spec.floor.w + 60, 0.1, spec.floor.d + 60);
  apron.position.set(spec.floor.cx, -0.16, -spec.floor.cz);
  group.add(apron);

  const byRole: Record<'wall' | 'furniture' | 'counter', THREE.BufferGeometry[]> = { wall: [], furniture: [], counter: [] };
  const outer: Record<Side, THREE.BufferGeometry[]> = { north: [], south: [], east: [], west: [] };
  for (const b of spec.boxes) (b.side ? outer[b.side] : byRole[b.role]).push(boxGeometry(b.w, b.h, b.d, b.cx, b.h / 2, -b.cz));
  const outerWalls: Partial<Record<Side, THREE.Mesh>> = {};
  for (const side of ['north', 'south', 'east', 'west'] as const) {
    const g = merged(outer[side], owned);
    if (!g) continue;
    const mesh = new THREE.Mesh(g, lambertMaterial(p.wall));
    outerWalls[side] = mesh;
    group.add(mesh);
  }
  const colors = { wall: p.wall, furniture: p.furniture, counter: p.counter } as const;
  for (const role of ['wall', 'furniture', 'counter'] as const) {
    const g = merged(byRole[role], owned);
    if (g) group.add(new THREE.Mesh(g, lambertMaterial(colors[role])));
  }

  const chairs: THREE.BufferGeometry[] = [];
  for (const s of spec.seats) {
    const rot = -s.rot;
    // Seat plate and backrest; the backrest sits behind the sitter (local +z), then the pair is rotated with the seat.
    const seat = boxGeometry(0.46, 0.06, 0.46, 0, 0.42, 0);
    const back = boxGeometry(0.46, 0.46, 0.05, 0, 0.68, 0.23);
    for (const part of [seat, back]) {
      part.rotateY(rot);
      part.translate(s.x, 0, -s.z);
      chairs.push(part);
    }
  }
  const chairGeometry = merged(chairs, owned);
  if (chairGeometry) group.add(new THREE.Mesh(chairGeometry, lambertMaterial(p.seat)));

  for (const m of spec.markers) {
    const disc = new THREE.Mesh(geo.ring, basicMaterial(p.marker, 1));
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(m.x, 0.02, -m.z);
    const r = Math.max(0.5, m.radius * 0.55);
    disc.scale.set(r, r, 1);
    group.add(disc);
    const post = new THREE.Mesh(geo.cylinder, basicMaterial(p.marker, 1));
    post.scale.set(0.035, 1.5, 0.035);
    post.position.set(m.x, 0.75, -m.z);
    group.add(post);
  }

  return { group, owned, outerWalls };
}
