import * as THREE from 'three';

import type { StageScene } from '../../../kit/stage/Stage3D';
import { createTurntable } from '../../../kit/stage/turntable';
import { getVehicle, paintOf } from '../engine/vehicles';
import type { CarStyle } from '../skins';
import { loadCarOnly } from './assets';
import { buildPbrCar } from './pbrCar';

/** A car alone in the showroom of the store, with the wheels, the livery and the neon being tried on. The model and the paint are the race's own. */
export async function buildCarStand(renderer: THREE.WebGLRenderer, look: { vehicle: string; paint: number; style: CarStyle; motion: boolean }): Promise<StageScene> {
  const spec = getVehicle(look.vehicle);
  const { car, env, dispose } = await loadCarOnly(spec.id);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0B0D14');
  scene.fog = new THREE.Fog('#0B0D14', 11, 26);
  const key = new THREE.DirectionalLight('#FFF1DC', 3.4);
  key.position.set(-4, 7, 5);
  const rim = new THREE.DirectionalLight('#8FB8FF', 3);
  rim.position.set(5, 3, -6);
  scene.add(new THREE.HemisphereLight('#C9D8FF', '#20222C', 1.1), key, rim);
  const model = buildPbrCar(spec, paintOf(spec, look.paint), env, car, { full: true, envK: 1.1, night: true, shadows: false, style: look.style });
  model.setHeadlights(0.6);
  return createTurntable({
    scene, thing: model.root, radius: 2.45, middle: 0.62, floor: '#151823', glow: '#FF6A3D', start: { yaw: 0.72, pitch: 0.2 }, motion: look.motion,
    dispose() { model.dispose(); dispose(); },
  });
}
