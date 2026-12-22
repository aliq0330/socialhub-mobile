import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import type { GraphicsSettings } from '../client/settingsModel.ts';
import type { Team } from '../engine/map.ts';
import type { RemoteView } from '../engine/netclient.ts';
import { HELD, PF } from '../engine/protocol.ts';
import { WEAPONS, isWeaponId } from '../engine/weapons.ts';
import type { WeaponId } from '../engine/weapons.ts';
import { CLIPS_GLB, SOLDIERS, WEAPON_GLB } from './assetFiles.ts';
import type { SoldierId } from './assetFiles.ts';
import { bake } from './baked.ts';
import { GRIPS, reloadStep } from './grips.ts';
import { closeHand, makeHand, placeOf, reach, refresh, refreshDown, turnBone, turnHand } from './limbs.ts';
import type { Hand } from './limbs.ts';
import { posedNow, poseEvery } from './poseRate.ts';
import { makeRig } from './rig.ts';
import type { Rig } from './rig.ts';
import { loadGlb, loadPicture } from './loader.ts';
import { proceduralTextures } from './textures.ts';
import { loadWeapon } from './weaponLook.ts';

/**
 * The other players: four soldiers from the owner's Meshy account, two per team (assets/nightfall/THIRD_PARTY.md). The legs play the
 * shared clips (walk, run, sprint, crouch, death) turned toward where the player moves; the chest and the weapon follow where the
 * server says the player aims, and both hands really hold that weapon (two-bone reach), also while reloading. On top: flinch when hit,
 * legs tucked in the air, hands on the bomb, a soft contact shadow, a small marker over teammates. Far players use a lighter mesh and
 * are posed less often (poseRate.ts); between two poses a soldier only glides along. Matrices are worked out by hand (rig.ts): one
 * pass over the skeleton per pose, nothing for a soldier nobody sees.
 */
export interface Characters {
  group: THREE.Group;
  ready: boolean;
  /** Why a soldier failed to load, if it did. */
  error: string | null;
  /** Call once per frame before `pose`. */
  begin(camera: THREE.PerspectiveCamera): void;
  /** Draws player `id` this frame (call for every visible player, then `endFrame`). */
  pose(id: number, team: Team, v: RemoteView, mate: boolean, dt: number): void;
  hit(id: number): void;
  /** Far soldiers are posed less often while the phone needs a rest. */
  setSparing(on: boolean): void;
  /** Has the soldier of a player who was not seen yet ready, so that meeting that player does not stop the picture. */
  prepare(id: number, team: Team): void;
  /** Muzzle of the weapon player `id` holds, if that player is drawn. */
  muzzle(id: number): THREE.Vector3 | null;
  endFrame(): void;
  dispose(): void;
}

export const TEAM_SOLDIERS: Record<Team, readonly [SoldierId, SoldierId]> = { defenders: ['sentinel', 'visor'], attackers: ['shemagh', 'balaclava'] };
export const soldierOf = (team: Team, id: number): SoldierId => TEAM_SOLDIERS[team][Math.abs(id) % 2] as SoldierId;

const TEAM_MARK: Record<Team, number> = { attackers: 0xffb040, defenders: 0x4aa8ff };
/** Hip height the clips were made with (clips.json). */
const CLIP_HIPS = 0.9281;
/** Ground speed of each clip at normal rate, m/s (clips.json). */
const CLIP_SPEED: Partial<Record<Clip, number>> = { Walk: 1.32, Run: 3.26, Sprint: 6.39, WalkBack: 0.81, CrouchWalk: 1.55 };
type Clip = 'Stand' | 'Walk' | 'Run' | 'Sprint' | 'WalkBack' | 'Crouch' | 'CrouchWalk' | 'DeathBack' | 'DeathFront';
/** Beyond this distance (metres) the light mesh is used; closer on the two lowest settings. */
const NEAR = 16;
const NEAR_CHEAP = 9;

const up = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const aim = new THREE.Vector3();
const wUp = new THREE.Vector3();
const wRight = new THREE.Vector3();
const pole = new THREE.Vector3();
const fingersTo = new THREE.Vector3();
const palmTo = new THREE.Vector3();
const mat4 = new THREE.Matrix4();
const box = new THREE.Sphere();
const frustum = new THREE.Frustum();
const camPos = new THREE.Vector3();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

interface Template {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
}

interface Soldier {
  id: SoldierId;
  root: THREE.Object3D;
  rig: Rig;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: Clip | null;
  bones: Record<string, THREE.Object3D | undefined>;
  hands: { L: Hand | null; R: Hand | null };
  lod: [THREE.Object3D | undefined, THREE.Object3D | undefined];
  weapon: THREE.Object3D | null;
  weaponId: WeaponId | null;
  weaponHeld: number;
  /** Weapon in the right hand's space, kept when the player dies. */
  drop: THREE.Matrix4 | null;
  mark: THREE.Sprite;
  shadow: THREE.Mesh;
  seen: boolean;
  unseen: number;
  dead: boolean;
  legYaw: number;
  /** 1 = weapon at the shoulder, 0 = carried low. */
  ready: number;
  flinch: number;
  flinchSide: number;
  recoil: number;
  wasFire: boolean;
  lastY: number;
  vy: number;
  air: number;
  reloadT: number;
  work: number;
  frame: number;
  /** Frames since the last pose, the time they took, and where the soldier stood then. */
  waited: number;
  owed: number;
  posedAt: THREE.Vector3;
  /** What the fingers were last closed to (left, right). */
  grip: [number, number];
}

export function createCharacters(gfx: GraphicsSettings): Characters {
  const group = new THREE.Group();
  group.matrixAutoUpdate = false;
  const soldiers = new Map<number, Soldier>();
  const templates = new Map<SoldierId, Template>();
  const weapons = new Map<string, THREE.Object3D>();
  const materials: THREE.Material[] = [];
  const tex = proceduralTextures();
  const cheap = gfx.preset === 'verylow' || gfx.preset === 'low';
  const shadows = gfx.shadows !== 'off';
  const near = cheap ? NEAR_CHEAP : NEAR;
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: tex.glow, color: 0x000000, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  let sparing = false;
  const api: Characters = {
    group,
    ready: false,
    error: null,
    begin(camera) {
      camera.getWorldPosition(camPos);
      frustum.setFromProjectionMatrix(mat4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    },
    pose,
    hit(id) {
      const s = soldiers.get(id);
      if (!s) return;
      s.flinch = 1;
      s.flinchSide = Math.random() - 0.5;
    },
    prepare(id, team) {
      if (soldiers.has(id)) return;
      const s = make(soldierOf(team, id), team);
      if (s) soldiers.set(id, s);
    },
    setSparing(on) {
      sparing = on;
    },
    muzzle(id) {
      const s = soldiers.get(id);
      if (!s?.weapon || !s.weaponId || !s.root.visible) return null;
      return s.weapon.localToWorld(new THREE.Vector3(...GRIPS[s.weaponId].muzzle));
    },
    endFrame,
    dispose,
  };

  const fail = (e: unknown) => {
    api.error = e instanceof Error ? e.message : String(e);
  };
  const clipsReady = loadGlb(CLIPS_GLB);
  for (const id of Object.keys(SOLDIERS) as SoldierId[]) {
    const files = SOLDIERS[id];
    Promise.all([loadGlb(files.glb), clipsReady])
      .then(([gltf, moves]) => {
        const scene = gltf.scene;
        scene.updateMatrixWorld(true);
        const mat = bake(
          cheap ? new THREE.MeshLambertMaterial({ color: 0x555555 }) : new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.85, metalness: 0, envMapIntensity: 0.7 }),
          'person',
        );
        materials.push(mat);
        loadPicture(files.color, true, true)
          .then((t) => {
            mat.map = t;
            if (TEAM_SOLDIERS.defenders.includes(id)) mat.color.setRGB(1.42, 1.33, 1.2);
            else mat.color.setScalar(0.9);
            mat.needsUpdate = true;
          })
          .catch(fail);
        if (mat instanceof THREE.MeshStandardMaterial && gfx.textures === 'high') {
          loadPicture(files.normal, true)
            .then((t) => {
              mat.normalMap = t;
              mat.normalScale.setScalar(0.7);
              mat.needsUpdate = true;
            })
            .catch(() => undefined);
          loadPicture(files.surface, true)
            .then((t) => {
              mat.roughnessMap = t;
              mat.roughness = 1;
              mat.needsUpdate = true;
            })
            .catch(() => undefined);
        }
        scene.traverse((o) => {
          const m = o as THREE.SkinnedMesh;
          if (!m.isMesh) return;
          m.material = mat;
          m.frustumCulled = false; // the whole soldier is tested in pose()
          m.castShadow = shadows;
        });
        const hips = scene.getObjectByName('Hips');
        const k = hips ? hips.position.y / CLIP_HIPS : 1;
        const clips = moves.animations.map((c) => {
          const copy = c.clone();
          for (const t of copy.tracks) if (t.name.endsWith('.position')) t.values = t.values.map((x) => x * k);
          return copy;
        });
        templates.set(id, { scene, clips });
        api.ready = templates.size === 4;
      })
      .catch(fail);
  }
  for (const id of Object.keys(WEAPON_GLB) as WeaponId[])
    loadWeapon(id, 'object', !cheap)
      .then((g) => weapons.set(id, g))
      .catch(() => undefined);

  function make(id: SoldierId, team: Team): Soldier | null {
    const t = templates.get(id);
    if (!t) return null;
    const root = cloneSkinned(t.scene);
    const bones: Record<string, THREE.Object3D | undefined> = {};
    root.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o;
    });
    root.position.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const hands = { L: makeHand(bones, 'Left'), R: makeHand(bones, 'Right') };
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of t.clips) {
      const a = mixer.clipAction(clip);
      if (clip.name.startsWith('Death')) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      actions.set(clip.name, a);
    }
    const mark = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: TEAM_MARK[team], transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
    mark.scale.set(0.35, 0.35, 1);
    mark.renderOrder = 5;
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.renderOrder = 1;
    group.add(root, shadow, mark);
    return {
      id, root, rig: makeRig(root, [bones.Head, bones.LeftHand, bones.RightHand]), mixer, actions, current: null, bones, hands,
      lod: [root.getObjectByName('lod0'), root.getObjectByName('lod1')],
      weapon: null, weaponId: null, weaponHeld: -1, drop: null, mark, shadow,
      seen: true, unseen: 0, dead: false, legYaw: 0, ready: 1, flinch: 0, flinchSide: 0, recoil: 0, wasFire: false,
      lastY: Number.NaN, vy: 0, air: 0, reloadT: -1, work: 0, frame: 0,
      waited: 99, owed: 0, posedAt: new THREE.Vector3(), grip: [-1, -1],
    };
  }

  function remove(s: Soldier): void {
    s.mixer.stopAllAction();
    if (s.weapon) group.remove(s.weapon);
    group.remove(s.root, s.shadow, s.mark);
    (s.mark.material as THREE.Material).dispose();
    for (const l of s.lod) (l as THREE.SkinnedMesh | undefined)?.skeleton.dispose();
  }

  function play(s: Soldier, clip: Clip, fade = 0.2): void {
    if (s.current === clip) return;
    const next = s.actions.get(clip);
    if (!next) return;
    const prev = s.current ? s.actions.get(s.current) : null;
    // Steps stay in step when walking turns into running.
    const phase = prev && CLIP_SPEED[clip] && s.current && CLIP_SPEED[s.current] ? prev.time / Math.max(0.01, prev.getClip().duration) : 0;
    next.reset();
    next.time = phase * next.getClip().duration;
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
    if (s.weapon) group.remove(s.weapon);
    s.weapon = null;
    s.weaponId = null;
    s.drop = null;
    if (src && name && isWeaponId(name)) {
      const w = src.clone();
      w.traverse((o) => {
        o.castShadow = shadows;
      });
      w.matrixAutoUpdate = true;
      group.add(w);
      s.weapon = w;
      s.weaponId = name;
      s.waited = 99;
    }
  }

  function pose(id: number, team: Team, v: RemoteView, mate: boolean, dt: number): void {
    const model = soldierOf(team, id);
    let s = soldiers.get(id);
    if (s && s.id !== model) {
      // Half time: the player changed sides.
      remove(s);
      soldiers.delete(id);
      s = undefined;
    }
    if (!s) {
      const made = make(model, team);
      if (!made) return;
      s = made;
      soldiers.set(id, s);
    }
    s.seen = true;
    const alive = (v.flags & PF.ALIVE) !== 0;
    s.root.position.set(v.x, v.y, v.z);
    s.root.rotation.y = v.yaw + Math.PI; // the models face +Z, yaw 0 looks toward -Z
    // Players we have not heard of for a while (enemies behind cover are not sent) fade out; what the camera cannot see costs nothing.
    box.center.set(v.x, v.y + 0.9, v.z);
    box.radius = 1.5;
    const shown = (v.stale < 20 || !alive) && frustum.intersectsSphere(box);
    s.root.visible = shown;
    s.shadow.visible = shown && v.y > -3.5;
    s.mark.visible = shown && mate && alive;
    s.mark.position.set(v.x, v.y + 2.1, v.z);
    setWeapon(s, v.held);
    if (s.weapon) s.weapon.visible = shown && s.work < 0.5;
    const dist = Math.hypot(v.x - camPos.x, v.z - camPos.z);
    if (s.lod[0] && s.lod[1]) {
      s.lod[0].visible = dist < near;
      s.lod[1].visible = !s.lod[0].visible;
    }

    const speed = Math.hypot(v.vx, v.vz);
    const firing = alive && (v.flags & PF.FIRE) !== 0;
    const working = alive && (v.flags & (PF.PLANT | PF.DEFUSE)) !== 0;
    const low = alive && (v.crouch > 0.45 || working);
    let legTarget = 0;
    if (!alive) {
      if (!s.dead) {
        s.dead = true;
        play(s, (id + Math.round(v.x * 10)) % 2 ? 'DeathBack' : 'DeathFront', 0.12);
        const a = s.current ? s.actions.get(s.current) : null;
        if (a) a.timeScale = 1.35;
      }
    } else {
      if (s.dead) s.drop = null;
      s.dead = false;
      let clip: Clip = low ? 'Crouch' : 'Stand';
      let back = false;
      if (speed > 0.35) {
        // Direction of travel against the facing: legs turn toward it, or step backward.
        const f = -v.vx * Math.sin(v.yaw) - v.vz * Math.cos(v.yaw);
        const r = v.vx * Math.cos(v.yaw) - v.vz * Math.sin(v.yaw);
        const ang = Math.atan2(-r, f);
        back = Math.abs(ang) > 1.85;
        legTarget = back ? wrap(ang - Math.PI) : ang;
        clip = low ? 'CrouchWalk' : speed > 5.5 && !back ? 'Sprint' : speed > 2.1 ? 'Run' : back ? 'WalkBack' : 'Walk';
      }
      play(s, clip);
      const a = s.actions.get(clip);
      const own = CLIP_SPEED[clip];
      if (a) a.timeScale = own ? clamp(speed / own, 0.5, clip === 'WalkBack' ? 2.4 : 1.9) * (back && clip !== 'WalkBack' ? -1 : 1) : 1;
    }
    s.legYaw += wrap(legTarget - s.legYaw) * Math.min(1, dt * 9);
    // Vertical speed from the snapshots; a big step is a respawn or a stair, not a jump.
    const dy = Number.isNaN(s.lastY) ? 0 : v.y - s.lastY;
    if (dt > 0) s.vy += ((Math.abs(dy) > 1 ? 0 : dy / dt) - s.vy) * Math.min(1, dt * 12);
    s.lastY = v.y;
    s.air += ((alive && !(v.flags & PF.ON_GROUND) && Math.abs(s.vy) > 0.8 ? 1 : 0) - s.air) * Math.min(1, dt * 10);
    const aiming = firing || (v.flags & PF.AIM) !== 0;
    s.ready += ((speed > 3.4 && !aiming && !low ? 0 : 1) - s.ready) * Math.min(1, dt * (aiming ? 16 : 6));
    s.work += ((working ? 1 : 0) - s.work) * Math.min(1, dt * 8);
    s.flinch = Math.max(0, s.flinch - dt * 4.5);
    if (firing && !s.wasFire) s.recoil = 1;
    else if (firing) s.recoil = Math.max(s.recoil, 0.6 + 0.4 * Math.sin(s.frame * 2.4));
    s.wasFire = firing;
    s.recoil = Math.max(0, s.recoil - dt * 9);
    if (alive && v.flags & PF.RELOAD) s.reloadT = s.reloadT < 0 ? 0 : s.reloadT + dt;
    else s.reloadT = -1;
    s.frame++;

    const flat = 1 - s.air * 0.6;
    s.shadow.position.set(v.x, v.y + 0.02, v.z);
    s.shadow.scale.set((alive ? 1.25 : 2) * flat, 1, (alive ? 1.25 : 2) * flat);

    // Out of sight nothing is posed; the time is made up for when the soldier is seen again.
    s.owed += dt;
    s.waited = shown ? s.waited + 1 : 99;
    if (!shown) return;
    s.rig.place();
    if (!posedNow(s.waited, poseEvery(dist, cheap || sparing, firing || s.flinch > 0))) {
      if (s.weapon) s.weapon.position.add(v3.copy(s.root.position).sub(s.posedAt));
      s.posedAt.copy(s.root.position);
      return;
    }
    s.waited = 0;
    s.posedAt.copy(s.root.position);
    s.mixer.update(s.owed);
    s.owed = 0;
    fwd.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
    right.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    const B = s.bones;
    // The chest leans into the aim; a hit jerks it back. The head keeps looking along the aim, cheek toward the stock.
    const lean = v.pitch * 0.5 - 0.06 * s.ready + s.flinch * 0.28 - s.work * 0.35;
    const cheek = (s.weaponId && GRIPS[s.weaponId].butt ? 0.32 : 0) * s.ready;
    // From the hips up to the head and the hands, each bone turned while its parent is already in place.
    for (const b of s.rig.chain) {
      if (alive) {
        if (b === B.Hips) turnBone(b, up, s.legYaw);
        else if (b === B.Spine) turnBone(b, up, -s.legYaw);
        else if (b === B.Spine1) turnBone(b, right, lean * 0.5);
        else if (b === B.Spine2) {
          turnBone(b, right, lean * 0.5);
          turnBone(b, up, -cheek + s.flinch * s.flinchSide);
        } else if (b === B.Head) {
          turnBone(b, up, cheek);
          turnBone(b, right, v.pitch * 0.4 - s.work * 0.4 - (s.reloadT >= 0 ? 0.3 : 0));
        }
      }
      refresh(b);
    }
    if (alive) {
      if (s.air > 0.02) tuck(s);
      holdWeapon(s, v);
    } else if (s.weapon && s.hands.R) {
      if (!s.drop) s.drop = new THREE.Matrix4().copy(s.hands.R.bone.matrixWorld).invert().multiply(s.weapon.matrixWorld);
      mat4.multiplyMatrices(s.hands.R.bone.matrixWorld, s.drop).decompose(s.weapon.position, s.weapon.quaternion, s.weapon.scale);
      if (s.weapon.position.y < v.y + 0.06) s.weapon.position.y = v.y + 0.06;
    }
    s.rig.finish();
  }

  /** Closes a hand, unless it is closed that way already. */
  function grip(s: Soldier, h: Hand, side: 0 | 1, all: number, index: number, thumb: number): void {
    const key = all * 10000 + index * 100 + thumb;
    if (s.grip[side] === key) return;
    s.grip[side] = key;
    closeHand(h, all, index, thumb);
  }

  /** In the air: both feet come up under the body. */
  function tuck(s: Soldier): void {
    const B0 = s.bones;
    for (const side of ['Left', 'Right'] as const) {
      const u = s.bones[`${side}UpLeg`];
      const l = s.bones[`${side}Leg`];
      const f = s.bones[`${side}Foot`];
      if (!u || !l || !f) continue;
      if (B0.Hips) refreshDown(B0.Hips, f);
      placeOf(f, v1);
      v1.y += 0.3 * s.air * (side === 'Left' ? 1 : 0.65);
      v1.addScaledVector(fwd, side === 'Left' ? 0.12 * s.air : -0.1 * s.air);
      reach(u, l, f, v1, fwd);
    }
  }

  function holdWeapon(s: Soldier, v: RemoteView): void {
    const B = s.bones;
    const { L, R } = s.hands;
    if (!L || !R || !B.RightArm || !B.RightForeArm || !B.LeftArm || !B.LeftForeArm || !B.Spine2) return;
    // Free hands (grenade, bomb): in front of the chest; on the bomb while planting or defusing.
    if (!s.weapon || !s.weaponId || s.work > 0.5) {
      const reachOut = 0.34 + s.work * 0.12;
      const down = 0.22 + s.work * 0.42;
      placeOf(B.Spine2, v2);
      for (const [h, sgn, u, l] of [[R, 1, B.RightArm, B.RightForeArm], [L, -1, B.LeftArm, B.LeftForeArm]] as const) {
        v1.copy(v2).addScaledVector(fwd, reachOut).addScaledVector(right, sgn * 0.12).addScaledVector(up, -down + s.work * Math.sin(s.frame * 0.35 + sgn) * 0.02);
        pole.set(0, -1, 0).addScaledVector(right, sgn * 0.7);
        reach(u, l, h.bone, v1, pole);
        turnHand(h, v3.copy(fwd).addScaledVector(up, -0.3 - s.work), wUp.copy(right).multiplyScalar(-sgn).addScaledVector(up, -s.work));
        grip(s, h, h === L ? 0 : 1, 0.7, 0.6, 0.5);
      }
      return;
    }
    const g = GRIPS[s.weaponId];
    const def = WEAPONS[s.weaponId];
    const rl = reloadStep(s.reloadT >= 0 ? Math.min(0.99, s.reloadT / Math.max(0.5, def.reload || 1.6)) : -1);
    // Barrel direction: along the aim, or down across the body when running.
    const relax = 1 - s.ready;
    const pitch = v.pitch * s.ready - relax * 0.55 - rl.lean * 0.15 + s.recoil * 0.03;
    aim.copy(fwd).multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch));
    aim.addScaledVector(right, -relax * 0.75 - rl.lean * 0.12).normalize();
    wRight.crossVectors(aim, up).normalize();
    wUp.crossVectors(wRight, aim);
    const roll = rl.lean * 0.5 + relax * 0.25;
    v1.copy(wUp);
    wUp.multiplyScalar(Math.cos(roll)).addScaledVector(wRight, -Math.sin(roll)).normalize();
    wRight.multiplyScalar(Math.cos(roll)).addScaledVector(v1, Math.sin(roll)).normalize();
    const origin = v2;
    placeOf(B.RightArm, origin);
    if (g.butt) {
      // Stock in the shoulder; carried a little lower and in front when running.
      origin.addScaledVector(right, -0.055 - relax * 0.02).addScaledVector(up, 0.055 - relax * 0.17).addScaledVector(fwd, 0.05 + relax * 0.1);
      origin.addScaledVector(aim, g.butt[2] - s.recoil * 0.025).addScaledVector(wUp, -g.butt[1]);
    } else if (def.cls === 'melee') {
      origin.addScaledVector(right, -0.05).addScaledVector(up, -0.24 + (v.flags & PF.FIRE ? 0.15 : 0)).addScaledVector(fwd, 0.3 + (v.flags & PF.FIRE ? 0.18 : 0));
    } else {
      origin.addScaledVector(right, -0.15).addScaledVector(up, -0.01 - relax * 0.25).addScaledVector(fwd, -0.02).addScaledVector(aim, 0.46 - relax * 0.16 - s.recoil * 0.03);
    }
    mat4.makeBasis(wRight, wUp, v1.copy(aim).negate());
    s.weapon.quaternion.setFromRotationMatrix(mat4);
    s.weapon.position.copy(origin);
    refresh(s.weapon);
    // Right hand: on the pistol grip, fingers forward around it, palm to the left.
    const weapon = s.weapon.matrixWorld;
    const f = fingersTo.copy(aim).addScaledVector(wUp, def.cls === 'melee' ? -0.1 : -0.45).normalize();
    const palm = palmTo.copy(wRight).negate();
    v1.set(g.right[0], g.right[1], g.right[2]).applyMatrix4(weapon).addScaledVector(f, -0.085).addScaledVector(palm, -0.028);
    reach(B.RightArm, B.RightForeArm, R.bone, v1, pole.set(0, -1, 0).addScaledVector(right, 0.75).addScaledVector(fwd, -0.2));
    turnHand(R, f, palm);
    grip(s, R, 1, 1, s.recoil > 0.1 ? 0.8 : 0.5, 0.8);
    // Left hand: under the front, around the other hand (pistol), or away with the magazine.
    if (def.cls === 'melee') {
      placeOf(B.Spine2, v1).addScaledVector(fwd, 0.3).addScaledVector(right, -0.18).addScaledVector(up, -0.12);
      reach(B.LeftArm, B.LeftForeArm, L.bone, v1, pole.set(0, -1, 0).addScaledVector(right, -0.7));
      turnHand(L, f.copy(fwd).addScaledVector(up, 0.8), palm.copy(right));
      grip(s, L, 0, 0.6, 0.6, 0.4);
      return;
    }
    const pistol = !g.butt;
    f.copy(aim).multiplyScalar(pistol ? 0.8 : 0.85).addScaledVector(wRight, pistol ? 0.35 : 0.42).addScaledVector(wUp, pistol ? -0.35 : 0.12).normalize();
    palm.copy(pistol ? wRight : wUp).addScaledVector(pistol ? wUp : wRight, 0.25).normalize();
    v1.set(g.left[0] + (g.mag[0] - g.left[0]) * rl.mag, g.left[1] + (g.mag[1] - g.left[1]) * rl.mag, g.left[2] + (g.mag[2] - g.left[2]) * rl.mag);
    v1.applyMatrix4(weapon).addScaledVector(f, -0.085).addScaledVector(palm, -0.028);
    v1.addScaledVector(up, -rl.down * 0.32).addScaledVector(fwd, -rl.down * 0.12);
    reach(B.LeftArm, B.LeftForeArm, L.bone, v1, pole.set(0, -1, 0).addScaledVector(right, -0.65));
    turnHand(L, f, palm);
    grip(s, L, 0, 0.8, 0.8, 0.5);
  }

  function endFrame(): void {
    for (const [id, s] of soldiers) {
      if (s.seen) s.unseen = 0;
      else {
        // Behind cover (not sent) for a moment, or gone for good.
        s.root.visible = false;
        s.shadow.visible = false;
        s.mark.visible = false;
        s.waited = 99;
        if (s.weapon) s.weapon.visible = false;
        // The stand-ins drawn behind the curtain (negative ids) go at once; a player's soldier waits hidden for the whole match, at no cost.
        if (++s.unseen > (id < 0 ? 2 : 60_000)) {
          remove(s);
          soldiers.delete(id);
        }
      }
      s.seen = false;
    }
  }

  function dispose(): void {
    for (const s of soldiers.values()) remove(s);
    soldiers.clear();
    for (const m of materials) m.dispose();
    shadowGeo.dispose();
    shadowMat.dispose();
    group.clear();
  }

  return api;
}
