import * as THREE from 'three';

import type { Pose } from './pose';
import type { AvatarSpec } from './avatarSpec';
import { basicMaterial, geo, lambertMaterial } from './threeShared';

/** A built avatar: a group plus the joints the pose animates. Everything inside uses shared geometry/materials. */
export interface AvatarRig {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  detail: 'full' | 'simple';
  /** The recipe this rig was built from; a different recipe means rebuild. */
  spec: AvatarSpec;
  /** Smoothed facing, radians. */
  yaw: number;
  /** Stops all avatars animating in lockstep. */
  phase: number;
  placed: boolean;
}

export const HIP_HEIGHT = 0.82;
const SEAT_DROP = 0.37;
const ARM_LEN = 0.56;

function mesh(g: THREE.BufferGeometry, color: string, sx: number, sy: number, sz: number, x = 0, y = 0, z = 0, doubleSided = false): THREE.Mesh {
  const m = new THREE.Mesh(g, lambertMaterial(color, doubleSided));
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  return m;
}

function hairMeshes(spec: AvatarSpec, r: number, out: THREE.Object3D[]): void {
  const c = spec.hair.color;
  const { shape } = spec.hair;
  if (shape === 'none') return;
  if (shape === 'puff') {
    out.push(mesh(geo.sphere, c, r * 1.32, r * 1.28, r * 1.32, 0, r * 0.15, 0.02));
    return;
  }
  out.push(mesh(geo.cap, c, r * 1.08, r * 1.08, r * 1.08, 0, 0.005, 0.012));
  if (shape === 'long') out.push(mesh(geo.box, c, r * 2.1, 0.46, r * 0.55, 0, -r * 0.75, r * 0.78));
  if (shape === 'bob') out.push(mesh(geo.box, c, r * 2.15, 0.22, r * 0.9, 0, -r * 0.1, r * 0.45));
  if (shape === 'ponytail') out.push(mesh(geo.box, c, 0.06, 0.3, 0.06, 0, -r * 0.35, r * 1.05));
  if (shape === 'bun') out.push(mesh(geo.sphere, c, r * 0.42, r * 0.42, r * 0.42, 0, r * 1.05, 0.01));
  if (shape === 'quiff') out.push(mesh(geo.box, c, r * 0.9, r * 0.35, r * 0.9, 0, r * 1.02, -r * 0.35));
}

function hatMeshes(spec: AvatarSpec, r: number, out: THREE.Object3D[]): void {
  const hat = spec.hat;
  if (!hat) return;
  if (hat.shape === 'beanie') out.push(mesh(geo.cap, hat.color, r * 1.15, r * 1.2, r * 1.15, 0, 0.025, 0));
  else if (hat.shape === 'sunhat') {
    out.push(mesh(geo.cylinder, hat.color, r * 2.3, 0.02, r * 2.3, 0, r * 0.62, 0));
    out.push(mesh(geo.cylinder, hat.color, r * 1.05, r * 0.5, r * 1.05, 0, r * 0.85, 0));
  } else {
    out.push(mesh(geo.cap, hat.color, r * 1.12, r * 1.12, r * 1.12, 0, 0.02, 0));
    out.push(mesh(geo.box, hat.color, r * 1.5, 0.02, r * 0.9, 0, r * 0.5, -r * 1.05));
  }
}

/**
 * Builds one avatar. `detail: 'simple'` is for players far from the camera: fewer parts, no face. Width/height come
 * from the avatar's own proportion sliders, so a tall broad avatar really is taller and broader.
 */
export function buildAvatar(spec: AvatarSpec, detail: 'full' | 'simple', phase: number): AvatarRig {
  const full = detail === 'full';
  const g = spec.scale.girth;
  const sh = spec.scale.shoulders;
  const torsoColor = spec.dress?.color ?? spec.outer?.color ?? spec.top.color;
  const torsoW = 0.36 * g * sh;
  const torsoD = 0.2 * g;

  const root = new THREE.Group();
  root.scale.setScalar(spec.scale.height);
  const hips = new THREE.Group();
  hips.position.y = HIP_HEIGHT;
  root.add(hips);

  const shadow = new THREE.Mesh(geo.disc, basicMaterial('#000000', 0.22));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.scale.set(0.38, 0.38, 1);
  root.add(shadow);

  // ---- legs -----------------------------------------------------------------
  const makeLeg = (side: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.095 * g, 0, 0);
    const pants = spec.bottom.length;
    const pantsLen = HIP_HEIGHT * (full ? pants : 1) - (full ? 0.07 : 0);
    leg.add(mesh(geo.box, spec.dress ? spec.skin : spec.bottom.color, 0.15 * g, pantsLen, 0.17 * g, 0, -pantsLen / 2, 0));
    if (full) {
      if (pants < 1 && !spec.dress) leg.add(mesh(geo.box, spec.skin, 0.12 * g, HIP_HEIGHT - 0.07 - pantsLen, 0.14 * g, 0, -pantsLen - (HIP_HEIGHT - 0.07 - pantsLen) / 2, 0));
      leg.add(mesh(geo.box, spec.shoes.color, 0.16 * g, 0.08, 0.27, 0, -HIP_HEIGHT + 0.04, -0.045));
    }
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  hips.add(legL, legR);

  if (spec.dress || spec.bottom.skirt) {
    const gown = spec.dress?.shape === 'gown';
    const len = gown ? 0.8 : 0.42;
    const color = spec.dress?.color ?? spec.bottom.color;
    hips.add(mesh(geo.cone, color, (gown ? 0.3 : 0.22) * g, len, (gown ? 0.3 : 0.22) * g, 0, -len / 2 + 0.04, 0, true));
  }

  // ---- torso & head ------------------------------------------------------------
  const torso = new THREE.Group();
  hips.add(torso);
  torso.add(mesh(geo.box, torsoColor, torsoW, 0.58, torsoD, 0, 0.29, 0));
  if (full && spec.scarf) torso.add(mesh(geo.cylinder, spec.scarf.color, 0.12, 0.07, 0.12, 0, 0.6, 0));
  if (full && spec.bag) torso.add(mesh(geo.box, spec.bag.color, 0.26, 0.3, 0.1, 0, 0.28, torsoD / 2 + 0.06));

  const r = 0.135 * spec.scale.head;
  const head = new THREE.Group();
  head.position.y = 0.58 + 0.03 + r;
  torso.add(head);
  head.add(mesh(geo.sphere, spec.skin, r, r * 1.08, r));
  const extras: THREE.Object3D[] = [];
  hairMeshes(spec, r, extras);
  if (full) {
    hatMeshes(spec, r, extras);
    head.add(mesh(geo.box, '#1B1B22', 0.022, 0.022, 0.012, -r * 0.36, 0.01, -r * 0.93));
    head.add(mesh(geo.box, '#1B1B22', 0.022, 0.022, 0.012, r * 0.36, 0.01, -r * 0.93));
    if (spec.facialHair) head.add(mesh(geo.box, spec.hair.color, r * 0.9, r * 0.45, r * 0.3, 0, -r * 0.62, -r * 0.78));
    if (spec.glasses) {
      const lens = spec.glasses.shape === 'sunglasses' ? '#15151B' : spec.glasses.color;
      head.add(mesh(geo.box, lens, r * 0.5, r * 0.3, 0.012, -r * 0.36, 0.01, -r * 1.0));
      head.add(mesh(geo.box, lens, r * 0.5, r * 0.3, 0.012, r * 0.36, 0.01, -r * 1.0));
    }
  } else if (spec.hat) {
    hatMeshes(spec, r, extras);
  }
  for (const o of extras) head.add(o);

  // ---- arms ------------------------------------------------------------------
  const sleeve = spec.dress && spec.dress.shape !== 'none' ? 0.5 : spec.top.sleeve;
  const sleeveLen = Math.min(ARM_LEN - 0.09, sleeve === 0 ? 0.07 : ARM_LEN * sleeve);
  const makeArm = (side: number): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (torsoW / 2 + 0.05), 0.52, 0);
    arm.add(mesh(geo.box, torsoColor, 0.1, sleeveLen, 0.11, 0, -sleeveLen / 2, 0));
    arm.add(mesh(geo.box, spec.skin, 0.085, ARM_LEN - sleeveLen, 0.095, 0, -sleeveLen - (ARM_LEN - sleeveLen) / 2, 0));
    return arm;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL, armR);

  return { root, hips, torso, head, armL, armR, legL, legR, detail, spec, yaw: 0, phase, placed: false };
}

/** Applies a pose to a rig. Angle conventions are documented in `pose.ts`. */
export function applyPose(rig: AvatarRig, pose: Pose): void {
  rig.hips.position.y = HIP_HEIGHT + (pose.seated ? -SEAT_DROP : 0) + pose.bodyY;
  rig.torso.rotation.x = -pose.bodyPitch;
  rig.torso.rotation.z = pose.bodyRoll;
  rig.head.rotation.x = -pose.headPitch;
  rig.legL.rotation.x = pose.legL;
  rig.legR.rotation.x = pose.legR;
  rig.armR.rotation.x = pose.armR.pitch;
  rig.armR.rotation.z = pose.armR.roll;
  rig.armL.rotation.x = pose.armL.pitch;
  rig.armL.rotation.z = -pose.armL.roll;
}

/** Shortest-way angle blend, so a turning avatar never spins the long way round. */
export function lerpAngle(from: number, to: number, k: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + d * k;
}
