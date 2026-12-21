import * as THREE from 'three';

import { spreadArm, type Quat } from '../engine/armSpread';

/**
 * Applies a worn outfit's arm clearance (`engine/armSpread.ts`) to a skinned model's skeleton. Call `restore()` before the mixer
 * updates and `apply()` after it: the clip then always starts from its own pose, so the turn never adds up (even for a bone a clip
 * has no track for). Shared by the app's rig (`avatarRig.ts`), the garment renders (`tools/garment-studio/headless`) and the studio's
 * viewer, so all three show the same pose.
 */
export interface ArmSpreadHandle {
  /** The turn in degrees (0: the clip's own pose); may be changed at any time (the studio's slider). */
  degrees: number;
  restore(): void;
  apply(): void;
}

/** Null when the model has no arm or chest bones. Build it in the rest pose (before any clip). */
export function createArmSpread(model: THREE.Object3D, degrees: number): ArmSpreadHandle | null {
  let left: THREE.Object3D | null = null;
  let right: THREE.Object3D | null = null;
  let chest: THREE.Object3D | null = null;
  model.traverse((n) => {
    // three.js drops the ":" of "mixamorig:LeftArm" from node names ("LeftForeArm" does not end with "LeftArm")
    if (!left && /LeftArm$/.test(n.name)) left = n;
    if (!right && /RightArm$/.test(n.name)) right = n;
    if (!chest && /Spine2$/.test(n.name)) chest = n;
  });
  const arms = [left, right] as Array<THREE.Object3D | null>;
  if (!arms[0] || !arms[1] || !chest) return null;
  const chestBone: THREE.Object3D = chest;
  // the model's forward axis (+z) in the chest's own frame, taken in the rest pose (before any clip)
  const qModel = new THREE.Quaternion();
  const qChest = new THREE.Quaternion();
  model.updateWorldMatrix(true, true);
  model.getWorldQuaternion(qModel);
  chestBone.getWorldQuaternion(qChest);
  const forwardInChest = new THREE.Vector3(0, 0, 1).applyQuaternion(qModel).applyQuaternion(qChest.clone().invert());
  const saved = arms.map((a) => a!.quaternion.clone());
  const parentQ = new THREE.Quaternion();
  const forward = new THREE.Vector3();
  let applied = false;
  const handle: ArmSpreadHandle = {
    degrees,
    restore() {
      if (!applied) return;
      arms.forEach((a, i) => a!.quaternion.copy(saved[i]!));
      applied = false;
    },
    apply() {
      if (!(handle.degrees > 0)) return;
      chestBone.getWorldQuaternion(qChest);
      forward.copy(forwardInChest).applyQuaternion(qChest);
      arms.forEach((a, i) => {
        const arm = a!;
        saved[i]!.copy(arm.quaternion);
        if (arm.parent) arm.parent.getWorldQuaternion(parentQ);
        else parentQ.identity();
        const q = spreadArm(arm.quaternion.toArray() as unknown as Quat, parentQ.toArray() as unknown as Quat, [forward.x, forward.y, forward.z], handle.degrees, i === 0 ? 'left' : 'right');
        arm.quaternion.set(q[0], q[1], q[2], q[3]);
      });
      applied = true;
    },
  };
  return handle;
}
