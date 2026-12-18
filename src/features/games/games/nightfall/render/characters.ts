import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import type { Team } from '../engine/map.ts';
import { HELD, PF } from '../engine/protocol.ts';
import type { RemoteView } from '../engine/netclient.ts';
import { SOLDIER_GLB, WEAPON_GLB } from './assetFiles.ts';
import { loadGlb } from './loader.ts';
import { proceduralTextures } from './textures.ts';

/**
 * Other players: the CC0 Quaternius SWAT soldier (assets/nightfall/THIRD_PARTY.md) with its 15 clips, blended by what the server says
 * the player does: idle, walk, run forward/back/left/right, shooting while standing or running, interacting (plant/defuse), hit and
 * death. Layers on top of the clip: crouching bends the legs (two-bone IK, feet stay on the ground), a jump tucks the legs, the
 * upper body follows the aim pitch and a reload dips and rolls the weapon (the pack has no jump or reload clip); the weapon in hand
 * is the real weapon model. Attackers wear sand-coloured gear, defenders navy; teammates get a small marker above the head.
 */
export interface Characters {
  group: THREE.Group;
  ready: boolean;
  /** Why the soldier model failed to load, if it did. */
  error: string | null;
  /** Draws player `id` this frame (call for every visible player, then `endFrame`). */
  pose(id: number, team: Team, v: RemoteView, mate: boolean, dt: number): void;
  hit(id: number): void;
  endFrame(): void;
  dispose(): void;
}

/** How far the body drops at full crouch (metres) and the knee-to-ankle length of the rig. */
const CROUCH_DROP = 0.4;
/** How far the feet tuck up in the air (metres). */
const JUMP_TUCK = 0.28;
const SHIN = 0.5;
const fwd = new THREE.Vector3();
const hip = new THREE.Vector3();
const knee = new THREE.Vector3();
const target = new THREE.Vector3();
const dir = new THREE.Vector3();
const bend = new THREE.Vector3();
const want = new THREE.Vector3();
const axis = new THREE.Vector3();
const tmp = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** The finger bone the model's own pistol is skinned to; carried weapons follow it. */
const GRIP_BONE = 'Middle1R';

const TEAM_COLOR: Record<Team, number> = { attackers: 0x6a5838, defenders: 0x22344f };
const TEAM_MARK: Record<Team, number> = { attackers: 0xe0a040, defenders: 0x4aa3ff };

type Clip = 'Idle_Gun' | 'Idle_Gun_Pointing' | 'Idle_Gun_Shoot' | 'Walk' | 'Run' | 'Run_Back' | 'Run_Left' | 'Run_Right' | 'Run_Shoot' | 'Interact' | 'Death' | 'HitRecieve';

interface Soldier {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: Clip | null;
  bones: Record<string, THREE.Bone | undefined>;
  hand: THREE.Object3D;
  weapon: THREE.Object3D | null;
  weaponHeld: number;
  team: Team | null;
  mark: THREE.Sprite;
  seen: boolean;
  dead: boolean;
  hitT: number;
  yaw: number;
  /** Last height and smoothed vertical speed (jump layer); reload layer clock. */
  lastY: number;
  vy: number;
  air: number;
  reloadT: number;
}

export function createCharacters(): Characters {
  const group = new THREE.Group();
  const soldiers = new Map<number, Soldier>();
  let template: { scene: THREE.Object3D; clips: THREE.AnimationClip[]; gripLocal: THREE.Matrix4 } | null = null;
  const weapons = new Map<string, THREE.Object3D>();
  const teamMats = new Map<string, THREE.Material>();
  const tex = proceduralTextures();
  const api: Characters = {
    group,
    ready: false,
    error: null,
    pose,
    hit,
    endFrame,
    dispose,
  };

  loadGlb(SOLDIER_GLB)
    .then((gltf) => {
      const scene = gltf.scene;
      scene.updateMatrixWorld(true);
      // Grip: where the model's own pistol sits in the bind pose (barrel along +Z), expressed in the space of the finger bone it is
      // skinned to. The node rest pose of this file is not the bind pose, so the skin's inverse bind matrices are the reference.
      let skin: THREE.SkinnedMesh | null = null;
      scene.getObjectByName('Pistol')?.traverse((o) => {
        if (!skin && (o as THREE.SkinnedMesh).isSkinnedMesh) skin = o as THREE.SkinnedMesh;
      });
      const pistol = skin as THREE.SkinnedMesh | null;
      if (!pistol) throw new Error('soldier.glb: Pistol skin missing');
      const bi = pistol.skeleton.bones.findIndex((b) => b.name === GRIP_BONE);
      const inv = pistol.skeleton.boneInverses[bi];
      if (bi < 0 || !inv) throw new Error(`soldier.glb: ${GRIP_BONE} missing`);
      const want = new THREE.Matrix4().compose(new THREE.Vector3(-0.715, 1.415, 0.075), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(1, 1, 1));
      const gripLocal = new THREE.Matrix4().copy(inv).multiply(pistol.bindMatrix).multiply(want);
      template = { scene, clips: gltf.animations, gripLocal };
      api.ready = true;
    })
    .catch((e: unknown) => {
      api.error = e instanceof Error ? e.message : String(e);
    });
  for (const id of Object.keys(WEAPON_GLB) as (keyof typeof WEAPON_GLB)[])
    loadGlb(WEAPON_GLB[id])
      .then((g) => weapons.set(id, g.scene))
      .catch(() => undefined);

  function make(team: Team): Soldier | null {
    if (!template) return null;
    const root = cloneSkinned(template.scene);
    const bones: Record<string, THREE.Bone | undefined> = {};
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        m.frustumCulled = false;
        m.castShadow = true;
        if (o.name === 'Pistol') o.visible = false;
      }
    });
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of template.clips) {
      const a = mixer.clipAction(clip);
      if (clip.name === 'Death') {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      if (clip.name === 'HitRecieve') a.setLoop(THREE.LoopOnce, 1);
      actions.set(clip.name, a);
    }
    const hand = new THREE.Object3D();
    hand.matrixAutoUpdate = false;
    hand.matrix.copy(template.gripLocal);
    bones[GRIP_BONE]?.add(hand);
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: TEAM_MARK[team], transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
    mark.scale.set(0.35, 0.35, 1);
    mark.position.set(0, 2.15, 0);
    mark.renderOrder = 5;
    root.add(mark);
    group.add(root);
    const s: Soldier = { root, mixer, actions, current: null, bones, hand, weapon: null, weaponHeld: -1, team: null, mark, seen: true, dead: false, hitT: 0, yaw: 0, lastY: Number.NaN, vy: 0, air: 0, reloadT: -1 };
    tint(s, team);
    return s;
  }

  function tint(s: Soldier, team: Team): void {
    if (s.team === team) return;
    s.team = team;
    s.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const out = mats.map((mat) => {
        if (!/Swat$/.test(mat.name)) return mat;
        const key = `${team}:${mat.name}`;
        let tm = teamMats.get(key);
        if (!tm) {
          tm = (mat as THREE.MeshStandardMaterial).clone();
          (tm as THREE.MeshStandardMaterial).color.setHex(TEAM_COLOR[team]);
          teamMats.set(key, tm);
        }
        return tm;
      });
      m.material = Array.isArray(m.material) ? out : (out[0] as THREE.Material);
    });
    (s.mark.material as THREE.SpriteMaterial).color.setHex(TEAM_MARK[team]);
  }

  function play(s: Soldier, clip: Clip, fade = 0.18): void {
    if (s.current === clip) return;
    const next = s.actions.get(clip);
    if (!next) return;
    const prev = s.current ? s.actions.get(s.current) : null;
    next.reset();
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev) prev.crossFadeTo(next, fade, false);
    s.current = clip;
  }

  function setWeapon(s: Soldier, held: number): void {
    if (s.weaponHeld === held) return;
    const name = HELD[held];
    const src = name ? weapons.get(name) : undefined;
    if (!src && name && name in WEAPON_GLB) return; // not loaded yet; try next frame
    s.weaponHeld = held;
    if (s.weapon) s.hand.remove(s.weapon);
    s.weapon = null;
    if (src) {
      const w = src.clone();
      w.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true;
      });
      s.hand.add(w);
      s.weapon = w;
    }
  }

  function pose(id: number, team: Team, v: RemoteView, mate: boolean, dt: number): void {
    let s = soldiers.get(id);
    if (!s) {
      const made = make(team);
      if (!made) return;
      s = made;
      soldiers.set(id, s);
    }
    tint(s, team);
    s.seen = true;
    s.root.visible = true;
    s.mark.visible = mate && (v.flags & PF.ALIVE) !== 0;
    const alive = (v.flags & PF.ALIVE) !== 0;
    s.root.position.set(v.x, v.y, v.z);
    // Model faces +Z; yaw 0 looks toward -Z.
    s.yaw = v.yaw;
    s.root.rotation.y = v.yaw + Math.PI;
    setWeapon(s, v.held);
    if (!alive) {
      if (!s.dead) {
        s.dead = true;
        play(s, 'Death', 0.1);
      }
    } else {
      s.dead = false;
      const speed = Math.hypot(v.vx, v.vz);
      // Velocity in the player's frame: forward (-sin, -cos), right (cos, -sin).
      const fwd = -v.vx * Math.sin(v.yaw) - v.vz * Math.cos(v.yaw);
      const right = v.vx * Math.cos(v.yaw) - v.vz * Math.sin(v.yaw);
      const firing = (v.flags & PF.FIRE) !== 0;
      let clip: Clip;
      let rate = 1;
      if (v.flags & (PF.PLANT | PF.DEFUSE)) clip = 'Interact';
      else if (speed < 0.4) clip = firing ? 'Idle_Gun_Shoot' : v.flags & PF.AIM ? 'Idle_Gun_Pointing' : 'Idle_Gun';
      else if (Math.abs(fwd) >= Math.abs(right)) {
        if (fwd > 0) {
          clip = firing ? 'Run_Shoot' : speed > 3.2 ? 'Run' : 'Walk';
          rate = clip === 'Walk' ? speed / 1.6 : speed / 4.8;
        } else {
          clip = 'Run_Back';
          rate = speed / 4;
        }
      } else {
        clip = right > 0 ? 'Run_Right' : 'Run_Left';
        rate = speed / 4.5;
      }
      play(s, clip);
      const a = s.actions.get(clip);
      if (a) a.timeScale = Math.max(0.5, Math.min(1.6, rate));
    }
    s.mixer.update(dt);
    // Jump layer: the pack has no jump clip, so the legs tuck while the player rises or falls (vertical speed from the snapshots).
    const dy = Number.isNaN(s.lastY) ? 0 : v.y - s.lastY;
    // A big step is a respawn or a stair snap, not a jump.
    if (dt > 0) s.vy += ((Math.abs(dy) > 1 ? 0 : dy / dt) - s.vy) * Math.min(1, dt * 12);
    s.lastY = v.y;
    const airborne = alive && Math.abs(s.vy) > 0.9;
    s.air += ((airborne ? 1 : 0) - s.air) * Math.min(1, dt * 10);
    // Layers on top of the clip: crouch (legs bend, body lowers), jump tuck, aim pitch (upper body), reload.
    const c = alive ? v.crouch : 0;
    if (c > 0.01 || s.air > 0.02) legsIK(s, CROUCH_DROP * c, JUMP_TUCK * s.air);
    if (alive) s.bones.Chest?.rotateX(-v.pitch * 0.7);
    // Reload layer (no reload clip in the pack): the weapon dips and rolls toward the body, the head looks down at it.
    if (alive && v.flags & PF.RELOAD) s.reloadT = s.reloadT < 0 ? 0 : s.reloadT + dt;
    else s.reloadT = -1;
    if (s.weapon) {
      const r = s.reloadT >= 0 ? Math.min(1, s.reloadT * 4) * (0.6 + 0.4 * Math.sin(s.reloadT * 5)) : 0;
      s.weapon.rotation.set(r * 0.5, 0, r * 0.7);
      s.weapon.position.y = -r * 0.04;
      if (r > 0) s.bones.Head?.rotateX(r * 0.35);
    }
    if (s.hitT > 0) {
      s.hitT -= dt;
      s.bones.Torso?.rotateX(Math.sin(s.hitT * 20) * 0.08);
    }
    // Fade out players we have not heard of for a while (enemies behind cover are not sent by the server).
    s.root.visible = v.stale < 20 || !alive;
  }

  /**
   * Leg layer (crouch and jump). The rig's feet are separate bones under Root (IK targets), so lowering the body keeps them on the ground; each leg
   * is then bent with a two-bone solve so the shin ends at its foot and the knee points forward.
   */
  function legsIK(s: Soldier, drop: number, lift: number): void {
    const body = s.bones.Body;
    if (!body) return;
    body.position.y -= drop;
    s.root.updateMatrixWorld(true);
    fwd.set(0, 0, 1).applyQuaternion(s.root.quaternion);
    for (const side of ['L', 'R'] as const) {
      const up = s.bones[`UpperLeg${side}`];
      const low = s.bones[`LowerLeg${side}`];
      const foot = s.bones[`Foot${side}`];
      if (!up || !low || !foot) continue;
      if (lift > 0 && foot.parent) {
        // Jump: the foot (an IK target bone) is raised and the leg folds to reach it.
        foot.getWorldPosition(target);
        target.y += lift;
        foot.position.copy(foot.parent.worldToLocal(target));
        foot.updateMatrixWorld(true);
      }
      up.getWorldPosition(hip);
      low.getWorldPosition(knee);
      foot.getWorldPosition(target);
      const l1 = hip.distanceTo(knee);
      const l2 = SHIN;
      dir.subVectors(target, hip);
      const d = Math.min(Math.max(dir.length(), 0.05), l1 + l2 - 1e-3);
      dir.normalize();
      const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      bend.copy(fwd).addScaledVector(dir, -fwd.dot(dir)).normalize();
      want.copy(hip).addScaledVector(dir, l1 * Math.cos(a)).addScaledVector(bend, l1 * Math.sin(a));
      aimBone(up, knee.sub(hip).normalize(), tmp.subVectors(want, hip).normalize());
      up.updateMatrixWorld(true);
      low.getWorldPosition(knee);
      axis.set(0, 1, 0).applyQuaternion(low.getWorldQuaternion(q1));
      aimBone(low, axis, tmp.subVectors(target, knee).normalize());
    }
  }

  /** Turns `bone` so that the world direction `from` (currently along the bone) becomes `to`. */
  function aimBone(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
    const parent = bone.parent;
    if (!parent) return;
    q1.setFromUnitVectors(from, to);
    bone.getWorldQuaternion(q2).premultiply(q1);
    parent.getWorldQuaternion(q3).invert();
    bone.quaternion.copy(q3.multiply(q2));
    bone.updateMatrixWorld(true);
  }

  function hit(id: number): void {
    const s = soldiers.get(id);
    if (s) s.hitT = 0.25;
  }

  function endFrame(): void {
    for (const [id, s] of soldiers) {
      if (!s.seen) {
        s.root.visible = false;
        // Forget soldiers that are long gone (left the match).
        if (!s.root.parent) soldiers.delete(id);
      }
      s.seen = false;
    }
  }

  function dispose(): void {
    for (const s of soldiers.values()) s.mixer.stopAllAction();
    soldiers.clear();
    for (const m of teamMats.values()) m.dispose();
    group.clear();
  }

  return api;
}
