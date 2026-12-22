import * as THREE from 'three';

import type { StageScene } from '../../../kit/stage/Stage3D';
import { createTurntable } from '../../../kit/stage/turntable';
import { lightStudio } from '../../../kit/stage/studio';
import { finishWeapon, loadWeapon } from './weaponLook';

/** The rifle in the finish being tried on, for the store. The same model and the same finish as in my own hands in a match. */
export async function buildWeaponStand(renderer: THREE.WebGLRenderer, quality: { reflections: boolean }, look: { finish: string; motion: boolean }): Promise<StageScene> {
  const shared = await loadWeapon('talon', 'hand', true);
  const gun = shared.clone();
  finishWeapon(gun, look.finish);
  const scene = new THREE.Scene();
  const freeLight = lightStudio(renderer, scene, { background: '#0A101C', key: '#FFD9A8', rim: '#8FB8FF', sky: '#B8CCF5', ground: '#1E2433', glow: 0.75, keyPower: 3.2 }, quality.reflections);
  renderer.toneMappingExposure = 1.5;
  const box = new THREE.Box3().setFromObject(gun);
  const size = box.getSize(new THREE.Vector3());
  gun.position.sub(box.getCenter(new THREE.Vector3()));
  const radius = Math.max(size.x, size.z) / 2;
  const holder = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(gun);
  tilt.position.y = size.y / 2 + radius * 0.34;
  tilt.rotation.x = 0.12;
  holder.add(tilt);
  return createTurntable({
    // The model and its surface belong to the game's own store of models.
    scene, thing: holder, radius, middle: tilt.position.y * 0.86, floor: '#131B2B', glow: '#4C8DFF', start: { yaw: 1.2, pitch: 0.16 }, motion: look.motion, dispose: freeLight,
  });
}
