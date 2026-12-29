// The page film.mjs opens: two avatars do a movement for two (`assets/avatars/pairs.glb`), drawn with the app's own avatar engine.
import * as THREE from 'three';

import type { AvatarCreatorConfig } from '../../../src/features/avatar/creator3d/engine/types';
import { STUDIO_FOV } from '../../../src/features/avatar/creator3d/engine/studioShot';
import { createRigFor, type AvatarRig } from '../../../src/features/avatar/creator3d/runtime/avatarRig';
import { addStudio, setUpStudioRenderer } from '../../../src/features/avatar/creator3d/runtime/studioScene';

export interface Film {
  a: AvatarCreatorConfig;
  b: AvatarCreatorConfig;
  clips: [string, string];
  width: number;
  height: number;
  /** Metres that fit into the picture's height, the height of its middle, and the camera's turn in degrees. */
  tall: number;
  middle: number;
  turn: number;
  /** The camera goes with the two. */
  follow?: boolean;
}

const canvas = document.createElement('canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
setUpStudioRenderer(renderer);
let shown: { scene: THREE.Scene; rigs: AvatarRig[]; film: Film; studio: ReturnType<typeof addStudio>; last: number } | null = null;

async function begin(film: Film): Promise<number> {
  shown?.rigs.forEach((r) => r.dispose());
  shown?.studio.dispose();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#efe6e1');
  const studio = addStudio(scene);
  studio.shadow.visible = false;
  const grid = new THREE.GridHelper(12, 24, '#cdbdb5', '#ddd0c9');
  scene.add(grid);
  const rigs = await Promise.all([createRigFor(film.a), createRigFor(film.b)]);
  rigs.forEach((r, i) => {
    scene.add(r.root);
    r.applyLook(i ? film.b : film.a);
  });
  shown = { scene, rigs, film, studio, last: 0 };
  const seconds = await Promise.all(rigs.map((r, i) => r.ready(film.clips[i]!)));
  return Math.min(...seconds);
}

function frame(t: number, turn?: number): string {
  const s = shown!;
  const f = s.film;
  const dt = Math.max(1 / 60, Math.min(0.1, t - s.last));
  s.last = t;
  const middle = new THREE.Vector3();
  s.rigs.forEach((r, i) => {
    r.play(f.clips[i]!);
    r.seek(t);
    r.update(dt, t);
    r.root.updateMatrixWorld(true);
    const h = r.hipsLocal();
    if (h) middle.add(new THREE.Vector3(h.x / 2, 0, h.z / 2));
  });
  if (!f.follow) middle.set(0, 0, 0);
  renderer.setSize(f.width, f.height, false);
  const yaw = ((turn ?? f.turn) * Math.PI) / 180;
  s.studio.lamps.rotation.y = yaw;
  const camera = new THREE.PerspectiveCamera(STUDIO_FOV, f.width / f.height, 0.05, 60);
  const far = f.tall / 2 / Math.tan((STUDIO_FOV * Math.PI) / 360);
  camera.position.set(middle.x + Math.sin(yaw) * far, f.middle + far * 0.12, middle.z + Math.cos(yaw) * far);
  camera.lookAt(middle.x, f.middle, middle.z);
  renderer.render(s.scene, camera);
  return canvas.toDataURL('image/jpeg', 0.9);
}

Object.assign(window, { begin, frame });
