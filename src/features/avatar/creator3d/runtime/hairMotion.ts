import * as THREE from 'three';

import type { HairUniforms } from './hairShade';

/** Long hair lags behind the head and swings out: one spring on the back of the head, how freely each point follows it is in the mesh (`_hair.w`). */
export interface HairMotion {
  update(dt: number): void;
}

/** Metres (on the model) the free end may hang behind. */
const MOST = 0.075;
const STIFF = 70;
const DAMP = 9;
const place = new THREE.Vector3();
const turn = new THREE.Matrix3();
const inverse = new THREE.Matrix4();
const size = new THREE.Vector3();

/** Null for short hair: nothing of it swings. */
export function createHairMotion(mesh: THREE.SkinnedMesh, root: THREE.Object3D, uniforms: HairUniforms): HairMotion | null {
  const free = mesh.geometry.getAttribute('_hair');
  let most = 0;
  for (let i = 0; i < free.count; i += 1) most = Math.max(most, free.getW(i));
  const head = mesh.skeleton.bones.find((b) => b.name.endsWith('Head'));
  if (most < 0.05 || !head) return null;
  /** Behind and below the head's joint: this point also moves when the head only turns. */
  const back = new THREE.Vector3(0, -0.12, -0.12);
  const was = new THREE.Vector3();
  const follower = new THREE.Vector3();
  const speed = new THREE.Vector3();
  let begun = false;
  return {
    update(dt) {
      head.updateWorldMatrix(true, false);
      place.copy(back).applyMatrix4(head.matrixWorld);
      // a new place in the room (a door, a seat) is not a movement
      if (!begun || place.distanceTo(was) > 0.6) {
        follower.copy(place);
        speed.set(0, 0, 0);
        begun = true;
      }
      was.copy(place);
      const steps = Math.min(4, Math.max(1, Math.ceil(dt / 0.02)));
      const h = Math.min(dt, 0.08) / steps;
      for (let i = 0; i < steps; i += 1) {
        speed.addScaledVector(place, STIFF * h).addScaledVector(follower, -STIFF * h).multiplyScalar(Math.exp(-DAMP * h));
        follower.addScaledVector(speed, h);
      }
      inverse.copy(root.matrixWorld).invert();
      const scale = mesh.getWorldScale(size).x / (root.getWorldScale(size).x || 1) || 1;
      const sway = uniforms.uSway.value.copy(follower).sub(place).applyMatrix3(turn.setFromMatrix4(inverse)).divideScalar(scale);
      const far = sway.length();
      if (far > 1e-6) sway.multiplyScalar((MOST * Math.tanh(far / MOST)) / far);
      // the back stops it on its way forward
      if (sway.z > 0.012) sway.z = 0.012;
    },
  };
}
