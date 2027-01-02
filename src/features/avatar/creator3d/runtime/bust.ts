import * as THREE from 'three';

import { slotOf } from '../engine/clothes';
import type { Expression } from '../engine/expression';
import { landmarksFor } from '../engine/faceModels';
import { PAINTED, SKIN_TONES } from '../engine/skin';
import type { AvatarCreatorConfig } from '../engine/types';

import { createRigFor } from './avatarRig';

/**
 * Only the head of somebody's avatar, with everything on it (hair or helmet, beard, glasses, make-up) and its living face: for a game whose players are
 * mostly head (Kafa Topu). The head's joint is the origin of `root`, the face looks along +z, one unit is the height from the chin to the crown.
 */
export interface AvatarBust {
  readonly root: THREE.Group;
  /** The colour of the skin below the picture of the day's light, for hands and legs that are not the avatar's own. */
  readonly skin: THREE.Color;
  readonly triangles: number;
  /** What the face does now; it glides there. */
  mood(e: Expression): void;
  /** Light the head gives by itself (burning, magic); black = none. */
  glow(c: THREE.Color): void;
  update(dt: number, time: number): void;
  dispose(): void;
}

/** A helmet of a one-piece costume belongs to its top; without that top the head wears plain hair of its own. */
const OWN_HAIR = { male: 'male_hair_black_crop', female: 'female_hair_ponytail' } as const;

export async function createBust(config: AvatarCreatorConfig): Promise<AvatarBust> {
  const hair = config.hair && slotOf(config.hair) === 'hair' ? config.hair : OWN_HAIR[config.sex];
  const rig = await createRigFor({ ...config, hair, top: undefined, bottom: undefined, shoes: undefined, wings: undefined });
  const lm = landmarksFor(config.sex, config.faceId);
  const model = rig.root.children[0]!;
  const unit = 1 / ((lm.head.eyeY - lm.chin.bottomY) * 2);
  const size = unit / model.scale.x;
  rig.root.scale.setScalar(size);
  rig.root.position.set(0, -lm.head.jointY * unit, -lm.head.centerZ * unit);
  const root = new THREE.Group();
  root.add(rig.root);
  const glowing: THREE.MeshStandardMaterial[] = [];
  let triangles = 0;
  rig.root.traverse((o) => {
    const bone = o as THREE.Bone;
    // the neck goes into a collar that is far narrower than this head
    if (bone.isBone && /Neck$/.test(o.name)) o.scale.set(0.5, 1, 0.5);
    if (bone.isBone && /Head$/.test(o.name)) o.scale.set(2, 1, 2);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!/^(Head:|Garment:|Under:|Beard|Glasses)/.test(mesh.name)) { mesh.visible = false; return; }
    triangles += (mesh.geometry.index?.count ?? 0) / 3;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (m.emissive) glowing.push(m);
  });
  return {
    root, triangles, skin: new THREE.Color(config.skinTone ? SKIN_TONES[config.skinTone] : PAINTED),
    mood: (e) => rig.mood(e),
    glow(c) { for (const m of glowing) m.emissive.copy(c); },
    update(dt, time) { rig.update(dt, time); },
    dispose() { rig.dispose(); root.removeFromParent(); },
  };
}
