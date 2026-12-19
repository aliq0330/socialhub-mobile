import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { WING_PLACEMENT, wingPose, type WingMotion } from '../engine/wings.ts';

/**
 * The wings on an avatar's back. The wing file is one skinned mesh with its own small rig; it is not skinned to the body. It
 * hangs on the body's upper-back bone (Spine2) at the middle of the two collar bones, at the place and size the owner fitted in
 * the wing lab page (`WING_PLACEMENT`), so every clip of the body carries it. The two wing arms are bent a little by the motion
 * of the clip that plays (`wingPose`).
 *
 * No React Native here (only Three.js), so a desktop page can run the same code.
 */
export interface WingsHandle {
  readonly root: THREE.Object3D;
  setMotion(motion: WingMotion): void;
  /** Per frame, after the body's animation. */
  update(seconds: number): void;
  dispose(): void;
}

export interface WingMaps {
  base: THREE.Texture;
  normal: THREE.Texture;
  mr: THREE.Texture;
}

function boneNamed(root: THREE.Object3D, pattern: RegExp): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  // three.js drops the ":" of "mixamorig:Spine2" from node names
  root.traverse((n) => {
    if (!found && (n as THREE.Bone).isBone && pattern.test(n.name)) found = n;
  });
  return found;
}

/**
 * Hangs the wings on `model` (the avatar's body, in its rest pose, already scaled and in the scene graph of its rig). Null when
 * the body has no upper-back bone or collar bones, or the file has no skinned mesh: the avatar is shown without wings then.
 */
export function attachWings(model: THREE.Object3D, gltf: GLTF, maps: WingMaps): WingsHandle | null {
  const spine = boneNamed(model, /Spine2$/);
  const left = boneNamed(model, /LeftShoulder$/);
  const right = boneNamed(model, /RightShoulder$/);
  if (!spine || !left || !right) return null;

  const wings = gltf.scene;
  let mesh: THREE.SkinnedMesh | null = null;
  wings.traverse((n) => {
    if (!mesh && (n as THREE.SkinnedMesh).isSkinnedMesh) mesh = n as THREE.SkinnedMesh;
  });
  if (!mesh) return null;
  const wingMesh: THREE.SkinnedMesh = mesh;
  wingMesh.frustumCulled = false;
  const material = new THREE.MeshStandardMaterial({ map: maps.base, normalMap: maps.normal, metalnessMap: maps.mr, roughnessMap: maps.mr, metalness: 1, roughness: 1, side: THREE.DoubleSide });
  (wingMesh.material as THREE.Material).dispose();
  wingMesh.material = material;

  // the arms the motion bends (the first turns with +angle, the second with -angle)
  const arms: THREE.Object3D[] = [];
  for (const name of WING_PLACEMENT.arms) {
    const bone = boneNamed(wings, new RegExp(`^${name}$`));
    if (bone) arms.push(bone);
  }
  const armBase = arms.map((b) => b.quaternion.clone());

  // the pivot is the middle of the wings' own box in their rest pose: the same spot the lab page used
  wings.updateMatrixWorld(true);
  const centre = new THREE.Box3().setFromObject(wings).getCenter(new THREE.Vector3());
  wings.position.sub(centre);

  const pivot = new THREE.Group();
  pivot.name = 'WingPivot';
  pivot.add(wings);
  pivot.scale.setScalar(WING_PLACEMENT.scale);
  pivot.position.set(WING_PLACEMENT.offset.x, WING_PLACEMENT.offset.y, WING_PLACEMENT.offset.z);
  pivot.rotation.set(0, WING_PLACEMENT.turn, 0);

  // the mount sits at the middle of the collar bones in the body's frame, then moves under the back bone with its place kept
  model.updateMatrixWorld(true);
  const middle = new THREE.Vector3();
  const other = new THREE.Vector3();
  left.getWorldPosition(middle);
  right.getWorldPosition(other);
  middle.add(other).multiplyScalar(0.5);
  const mount = new THREE.Group();
  mount.name = 'WingMount';
  mount.add(pivot);
  model.add(mount);
  mount.position.copy(model.worldToLocal(middle));
  mount.updateMatrixWorld(true);
  spine.attach(mount);

  let motion: WingMotion = 'idle';
  const handle: WingsHandle = {
    root: mount,
    setMotion(next) {
      motion = next;
    },
    update(seconds) {
      const pose = wingPose(motion, seconds);
      pivot.rotation.x = pose.lean;
      const axis = new THREE.Vector3(0, 1, 0);
      arms.forEach((bone, i) => {
        const turn = new THREE.Quaternion().setFromAxisAngle(axis, i === 0 ? pose.arm : -pose.arm);
        bone.quaternion.copy(armBase[i]!).multiply(turn);
      });
    },
    dispose() {
      wingMesh.geometry.dispose();
      material.dispose();
      mount.removeFromParent();
    },
  };
  return handle;
}
