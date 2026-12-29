// The page ceremony.mjs opens: the wedding hall with the couple and the registrar at any second of the ceremony, with the app's own places, movements,
// register and cameras (src/features/places/engine/ceremony.ts). The people are put down the way ThreeWorldView does it.
import * as THREE from 'three';

import { createDefaultCreatorConfig, normalizeCreatorConfig } from '../../../src/features/avatar/creator3d/engine/config';
import { IDLE_CLIP } from '../../../src/features/avatar/creator3d/engine/animations';
import type { AvatarCreatorConfig } from '../../../src/features/avatar/creator3d/engine/types';
import { createRigFor, type AvatarRig } from '../../../src/features/avatar/creator3d/runtime/avatarRig';
import { poseOf, registerAt, registrarAt, shotOf, type Pose, type Shot, type Side } from '../../../src/features/places/engine/ceremony';
import type { Step } from '../../../src/features/places/engine/wedding';
import { groundHeight } from '../../../src/features/world/rendering/three/decor/index';
import { VENUES } from '../../../src/features/world/rendering/three/decor/venues';
import { shotCamera } from '../../../src/features/world/rendering/three/filmCamera';
import { createRegister } from '../../../src/features/world/rendering/three/register';
import { EMOTE_CLIP } from '../../../src/shared/venue/emotes';
import { made, open } from '../../venues/preview/venue';

const people: { rig: AvatarRig; look: AvatarCreatorConfig; last: Pose | null; yaw: number; sit: number; held: boolean }[] = [];
const register = createRegister();
const hall = VENUES['wedding-registry-office']!;
let lead: Side = 'a';
let clock = 0;

async function begin(looks: AvatarCreatorConfig[], leads: Side): Promise<void> {
  lead = leads;
  await open('/assets/venues', 'wedding-registry-office');
  const { scene, renderer } = made();
  renderer.toneMapping = THREE.NeutralToneMapping;
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a5f6e', 1.5));
  const sun = new THREE.DirectionalLight('#fff4e8', 1.7);
  sun.position.set(-2, 6, -2);
  sun.target.position.set(0, 0, -11);
  scene.add(sun, sun.target, register.root);
  for (const l of looks) {
    const look = normalizeCreatorConfig({ ...createDefaultCreatorConfig(l.sex), ...l });
    const rig = await createRigFor(look);
    await rig.ready('Kissing_lead');
    scene.add(rig.root);
    people.push({ rig, look, last: null, yaw: 0, sit: 0, held: false });
  }
}

function advance(step: Step, t: number, dt: number): void {
  clock += dt;
  const poses = [poseOf(step, t, 'a', lead), poseOf(step, t, 'b', lead), step === 'photo' ? null : registrarAt(step, t)];
  people.forEach((p, i) => {
    const pose = poses[i];
    p.rig.root.visible = !!pose;
    if (!pose) return;
    p.rig.applyLook(p.look);
    const cut = !p.last || ((p.held || !!pose.held) && Math.hypot(pose.x - p.last.x, pose.z - p.last.z) > 0.25);
    const want = Math.PI - pose.rot;
    const turn = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw));
    p.yaw += cut ? turn : turn * 0.35;
    const clip = pose.held?.clip ?? (pose.movement === 'sit' ? 'Sit' : pose.movement === 'walk' ? 'Walk' : (EMOTE_CLIP[pose.animation ?? 'idle'] ?? IDLE_CLIP));
    p.rig.play(clip);
    if (cut) p.rig.cut();
    if (pose.held) p.rig.seek(pose.held.at);
    p.held = !!pose.held;
    p.last = pose;
    p.rig.update(dt, clock);
    const ground = groundHeight(hall, pose.x, pose.z);
    p.rig.root.rotation.y = p.yaw;
    p.rig.root.position.set(pose.x, ground, -pose.z);
    p.sit = Math.min(1, Math.max(0, p.sit + (pose.movement === 'sit' ? dt : -dt) / 0.3));
    const h = p.sit > 0 ? p.rig.hipsLocal() : null;
    if (h) {
      const [fx, fz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      const to = new THREE.Vector3(pose.x - fx * 0.03 - (h.x * fz + h.z * fx), ground + 0.6 - h.y, -pose.z - fz * 0.03 - (-h.x * fx + h.z * fz));
      p.rig.root.position.lerp(to, p.sit);
    }
  });
  const r = registerAt(step, t, lead);
  register.update(r, groundHeight(hall, r.x, r.z));
}

/** Plays from a little before `t` (gliding, cloth) and draws it; `own`: another camera than the ceremony's. */
function frame(step: Step, t: number, w: number, h: number, run: number, own?: Shot): string {
  const { renderer, scene, venue } = made();
  const n = Math.max(1, Math.round(run * 30));
  for (let i = n - 1; i >= 0; i -= 1) advance(step, Math.max(0, t - i / 30), run / n);
  const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 200);
  shotCamera(camera, own ?? shotOf(step, t, lead)!, w, h);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  venue.sort(camera);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/jpeg', 0.9);
}
Object.assign(window, { begin, frame });
