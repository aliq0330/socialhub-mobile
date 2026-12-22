import * as THREE from 'three';

import { refresh } from './limbs.ts';

/**
 * A cloned soldier's skeleton, with its matrices worked out by hand. three.js would recompute every bone of every soldier at each frame,
 * seen or not, and again for each turn asked for; here a pose is one pass, and a soldier that is not posed this frame costs nothing: the
 * finished pose glides along with `root` (the skin is stored relative to where the soldier stood when posed).
 */
export interface Rig {
  /** Bones from the hips up to the given ends, parents first. The caller turns and `refresh`es them in this order. */
  chain: THREE.Object3D[];
  /**
   * Plays the clips on. The mixer leaves a bone alone while its clip holds it still, so whatever was turned on top of the last pose would
   * be turned again, and again: a chest that spins and folds. Every pose therefore starts from the clip's own one.
   */
  animate(mixer: THREE.AnimationMixer, dt: number): void;
  /** Puts the soldier where `root` is now. */
  place(): void;
  /** After the chain is done: everything else (legs, fingers), and the skins take the new pose. */
  finish(): void;
}

export function makeRig(root: THREE.Object3D, ends: (THREE.Object3D | undefined)[]): Rig {
  const inChain = new Set<THREE.Object3D>();
  for (const end of ends) for (let o: THREE.Object3D | null = end ?? null; o && o !== root; o = o.parent) inChain.add(o);
  const chain: THREE.Object3D[] = [];
  const rest: THREE.Object3D[] = [];
  const skins: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    o.matrixAutoUpdate = false;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) skins.push(o as THREE.SkinnedMesh);
    else if (o !== root) (inChain.has(o) ? chain : rest).push(o);
  });
  // Turns and places as the clips left them, before anything was turned on top.
  // (The clips have no fingers: those stay as the hand closed them.)
  const bones = [...chain, ...rest].filter((b) => !/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(b.name)); // i18n-ignore: bone names
  const turns = bones.map((b) => b.quaternion.clone());
  const places = bones.map((b) => b.position.clone());
  const nothing = () => undefined;
  // The scene's own pass over all matrices stops here.
  root.updateMatrixWorld = nothing;
  const stale = new Set<THREE.Skeleton>();
  for (const s of skins) {
    // Only a skin that has a new pose sends its bones to the phone's graphics chip.
    const { skeleton } = s;
    const update = skeleton.update.bind(skeleton);
    skeleton.update = () => {
      if (stale.delete(skeleton)) update();
    };
    stale.add(skeleton);
  }
  return {
    chain,
    animate(mixer, dt) {
      for (let i = 0; i < bones.length; i++) {
        const b = bones[i]!;
        b.quaternion.copy(turns[i]!);
        b.position.copy(places[i]!);
      }
      mixer.update(dt);
      for (let i = 0; i < bones.length; i++) {
        const b = bones[i]!;
        turns[i]!.copy(b.quaternion);
        places[i]!.copy(b.position);
      }
    },
    place() {
      refresh(root);
      for (const s of skins) s.matrixWorld.copy(root.matrixWorld);
    },
    finish() {
      for (const o of rest) refresh(o);
      for (const s of skins) {
        s.bindMatrixInverse.copy(root.matrixWorld).invert();
        stale.add(s.skeleton);
      }
    },
  };
}
