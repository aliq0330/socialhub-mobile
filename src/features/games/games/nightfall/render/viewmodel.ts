import * as THREE from 'three';

import type { GraphicsSettings } from '../client/settingsModel.ts';
import { MOON_DIR } from '../engine/lightGrid.ts';
import type { MapDef } from '../engine/map.ts';
import { lookOf } from './looks.ts';
import type { Team } from '../engine/map.ts';
import type { WeaponId } from '../engine/weapons.ts';
import { WEAPONS, isWeaponId } from '../engine/weapons.ts';
import { ARMS, WEAPON_GLB } from './assetFiles.ts';
import { bake } from './baked.ts';
import { GRIPS, reloadStep } from './grips.ts';
import { closeHand, makeHand, placeOf, reach, refresh, refreshDown, turnHand } from './limbs.ts';
import type { Hand } from './limbs.ts';
import { loadGlb, loadPicture } from './loader.ts';
import { proceduralTextures } from './textures.ts';
import { finishWeapon, loadWeapon } from './weaponLook.ts';

/**
 * First-person weapon: the real weapon model in the gloved hands of the player's own team, drawn in its own pass (never clips into
 * walls). Both hands hold the weapon through a two-bone reach, so they follow every movement: bob, look sway, the recoil springs,
 * the reload (left hand to the magazine and back), the draw from below, knife slashes and the aim-down-sights pose. Shots add a
 * flash of light, a star at the muzzle and an empty case. The light of the place the player stands in falls on hands and weapon.
 */
export type Held = WeaponId | 'he' | 'smoke' | 'bomb' | null;

export interface ViewModel {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setHeld(h: Held): void;
  setTeam(t: Team): void;
  /** One shot fired (kick, flash, empty case). */
  fire(): void;
  knife(heavy: boolean): void;
  update(o: {
    dt: number;
    time: number;
    speed: number;
    onGround: boolean;
    lookDX: number;
    lookDY: number;
    aim: number;
    reload: number;
    crouch: number;
    aspect: number;
    /** World camera, so the moon shines on the weapon from where it stands. */
    view: THREE.Quaternion;
  }): void;
  /** Muzzle position in view space (x right, y up, z forward negative). */
  muzzleView(): THREE.Vector3;
  dispose(): void;
}

const HIP: Record<string, [number, number, number]> = {
  rifle: [0.155, -0.185, -0.5],
  smg: [0.145, -0.175, -0.44],
  sniper: [0.155, -0.18, -0.5],
  shotgun: [0.155, -0.18, -0.42],
  pistol: [0.09, -0.155, -0.46],
  melee: [0.17, -0.18, -0.42],
  item: [0.14, -0.18, -0.44],
};

/** A spring that overshoots a little and settles: position, velocity, stiffness, damping. */
class Spring {
  x = 0;
  v = 0;
  k: number;
  c: number;
  constructor(k: number, c: number) {
    this.k = k;
    this.c = c;
  }
  step(dt: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    for (let i = 0; i < n; i++) {
      this.v += (-this.k * this.x - this.c * this.v) * (dt / n);
      this.x += this.v * (dt / n);
    }
  }
}

export function createViewModel(gfx: GraphicsSettings, map: MapDef, finish = 'steel'): ViewModel {
  const lit = lookOf(map).hand;
  const from = map.sun ?? MOON_DIR;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
  const tex = proceduralTextures();
  const cheap = gfx.preset === 'verylow' || gfx.preset === 'low';
  scene.add(new THREE.HemisphereLight(lit.sky, lit.ground, lit.hemi));
  const key = new THREE.DirectionalLight(lit.key, lit.level);
  scene.add(key, key.target);
  // A soft light over the shoulder: the weapon never sinks into the dark.
  const fill = new THREE.DirectionalLight(0xffdcb8, lit.fill);
  fill.position.set(-0.6, 0.7, 1);
  scene.add(fill);
  const flashLight = new THREE.PointLight(0xffb060, 0, 3, 1.6);
  scene.add(flashLight);

  const rig = new THREE.Group();
  scene.add(rig);
  const holder = new THREE.Group();
  rig.add(holder);

  // ------------------------------------------------------------ arms, one pair per team
  interface Arms {
    root: THREE.Object3D;
    bones: Record<string, THREE.Object3D | undefined>;
    rest: Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion }>;
    L: Hand;
    R: Hand;
  }
  const arms: Partial<Record<Team, Arms>> = {};
  const own: { dispose(): void }[] = [];
  let team: Team = 'defenders';
  for (const t of ['defenders', 'attackers'] as const)
    loadGlb(ARMS[t].glb)
      .then((gltf) => {
        const root = gltf.scene;
        root.rotation.set(0, 0, 0);
        root.position.set(0, 0, 0);
        root.updateMatrixWorld(true);
        const bones: Record<string, THREE.Object3D | undefined> = {};
        const rest = new Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion }>();
        const mat = bake(cheap ? new THREE.MeshLambertMaterial({ color: 0x666666 }) : new THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.8, metalness: 0, envMapIntensity: 0.6 }), 'hand');
        own.push(mat);
        root.traverse((o) => {
          const m = o as THREE.SkinnedMesh;
          if (m.isMesh) {
            m.material = mat;
            m.frustumCulled = false;
          } else if (o !== root) {
            if (!bones[o.name]) bones[o.name] = o;
            rest.set(o, { p: o.position.clone(), q: o.quaternion.clone() });
          }
        });
        const L = makeHand(bones, 'Left'); // i18n-ignore: bone name
        const R = makeHand(bones, 'Right'); // i18n-ignore: bone name
        if (!L || !R) return;
        loadPicture(ARMS[t].color, true, true)
          .then((p) => {
            mat.map = p;
            mat.color.setScalar(t === 'defenders' ? 0.85 : 0.9);
            mat.needsUpdate = true;
          })
          .catch(() => undefined);
        if (mat instanceof THREE.MeshStandardMaterial)
          loadPicture(ARMS[t].normal, true)
            .then((p) => {
              mat.normalMap = p;
              mat.needsUpdate = true;
            })
            .catch(() => undefined);
        // Shoulders just under the camera, facing the way it looks.
        root.rotation.y = Math.PI;
        root.position.set(0, -1.66, 0.02);
        arms[t] = { root, bones, rest, L, R };
        root.visible = false;
        scene.add(root);
      })
      .catch(() => undefined);

  const models = new Map<string, THREE.Object3D>();
  const tops = new Map<string, number>();
  for (const id of Object.keys(WEAPON_GLB) as (keyof typeof WEAPON_GLB)[])
    loadWeapon(id, 'hand', !cheap)
      .then((g) => {
        const m = g.clone();
        finishWeapon(m, finish);
        m.traverse((o) => {
          o.frustumCulled = false;
        });
        models.set(id, m);
        // Top of the weapon: aiming down the sights puts it just under the centre of the screen.
        tops.set(id, new THREE.Box3().setFromObject(m).max.y);
        if (held === id) attach();
      })
      .catch(() => undefined);
  // Grenades and the bomb are drawn here (no licensed model for them).
  const he = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3b4a2c, roughness: 0.7 }));
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.03, 8), new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.4 }));
    top.position.y = 0.05;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, 0.012), top.material);
    lever.position.set(0.03, 0.03, 0);
    he.add(body, top, lever);
  }
  const smoke = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.5, metalness: 0.4 }));
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.033, 0.02, 12), new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 0.6 }));
    band.position.y = 0.02;
    smoke.add(body, band);
  }
  const bomb = new THREE.Group();
  {
    const brick = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.13), new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 0.8 }));
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.07), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }));
    pad.position.set(0, 0.042, 0);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.004, 0.025), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
    screen.position.set(0, 0.051, -0.015);
    const wire = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.005, 6, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xc03020 }));
    wire.position.set(0, 0.04, 0.05);
    bomb.add(brick, pad, screen, wire);
  }


  // ------------------------------------------------------------ muzzle flash and empty cases
  const flashMat = new THREE.SpriteMaterial({ map: tex.flash, color: new THREE.Color(3.2, 2.3, 1.3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const flashStar = new THREE.Sprite(flashMat);
  const glowMat = new THREE.SpriteMaterial({ map: tex.glow, color: new THREE.Color(0.7, 0.36, 0.12), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const flashGlow = new THREE.Sprite(glowMat);
  flashStar.visible = false;
  flashGlow.visible = false;
  scene.add(flashGlow, flashStar);
  let flashT = 1;
  const caseGeo = new THREE.CylinderGeometry(0.0035, 0.0042, 0.02, 7).rotateX(Math.PI / 2);
  const caseMat = new THREE.MeshStandardMaterial({ color: 0xc8963c, metalness: 0.9, roughness: 0.3, envMapIntensity: 2 });
  const cases = Array.from({ length: 6 }, () => {
    const mesh = new THREE.Mesh(caseGeo, caseMat);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, v: new THREE.Vector3(), spin: new THREE.Vector3(), t: 9 };
  });
  let caseNext = 0;
  own.push(flashMat, glowMat, caseGeo, caseMat);

  let held: Held = null;
  let current: THREE.Object3D | null = null;
  let draw = 1;
  const back = new Spring(420, 26);
  const climb = new Spring(300, 20);
  const side = new Spring(260, 18);
  const drop = new Spring(170, 17);
  let swing = 0;
  let swingHeavy = false;
  let bobT = 0;
  let wasGround = true;
  const sway = new THREE.Vector2();
  const muzzle = new THREE.Vector3(0, 0, -0.5);
  const inv = new THREE.Quaternion();
  const f = new THREE.Vector3();
  const palm = new THREE.Vector3();
  const at = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const Z = new THREE.Vector3();

  const cls = (h: Held): string => (h && isWeaponId(h) ? WEAPONS[h].cls : 'item');

  function attach(): void {
    if (current) holder.remove(current);
    current = null;
    if (!held) return;
    if (held === 'he') current = he;
    else if (held === 'smoke') current = smoke;
    else if (held === 'bomb') current = bomb;
    else current = models.get(held) ?? null;
    if (current) holder.add(current);
    const melee = cls(held) === 'melee';
    holder.rotation.set(melee ? 0.55 : 0, melee ? 0.45 : 0, melee ? -0.35 : 0);
    if (isWeaponId(held)) muzzle.set(...GRIPS[held].muzzle);
    else muzzle.set(0, 0, -0.1);
  }

  /** Puts both arms on what is held, after the rig has moved. */
  function hold(reload: number, time: number): void {
    const A = arms[team];
    for (const t of ['defenders', 'attackers'] as const) {
      const o = arms[t];
      if (o) o.root.visible = t === team && !!held && rig.visible;
    }
    if (!A || !held || !rig.visible) return;
    for (const [o, r] of A.rest) {
      o.position.copy(r.p);
      o.quaternion.copy(r.q);
    }
    holder.updateWorldMatrix(true, true);
    holder.matrixWorld.extractBasis(X, Y, Z); // Z points back toward the eye
    const c = cls(held);
    const g = isWeaponId(held) ? GRIPS[held] : null;
    const rl = reloadStep(reload);
    const arm = (sd: 'Left' | 'Right', h: Hand, target: THREE.Vector3, sgn: number, grip: number, index: number, thumb: number) => {
      const u = A.bones[`${sd}Arm`];
      const l = A.bones[`${sd}ForeArm`];
      if (!u || !l) return;
      // The shoulder follows a far target a little (a real one does), so the arm never ends in the air.
      A.root.updateWorldMatrix(true, false);
      refreshDown(A.root, h.bone);
      placeOf(u, pole);
      const d = pole.distanceTo(target);
      const len = 0.5;
      if (d > len) {
        pole.lerp(target, (d - len) / d);
        u.position.copy(u.parent!.worldToLocal(pole));
        refresh(u);
        refreshDown(u, h.bone);
      }
      reach(u, l, h.bone, target, pole.set(sgn * 0.75, -1, 0.25));
      turnHand(h, f, palm);
      closeHand(h, grip, index, thumb);
    };
    // Right hand.
    f.copy(Z).multiplyScalar(-1).addScaledVector(Y, c === 'melee' ? -0.25 : -0.42).addScaledVector(X, -0.1).normalize();
    palm.copy(X).multiplyScalar(-1);
    const rp = g ? g.right : c === 'item' && held === 'bomb' ? [0.1, 0, 0.03] : [0, -0.01, 0.005];
    at.set(rp[0] as number, rp[1] as number, rp[2] as number).applyMatrix4(holder.matrixWorld).addScaledVector(f, -0.085).addScaledVector(palm, -0.03);
    arm('Right', A.R, at, 1, 1, back.x > 0.004 ? 0.85 : 0.55, 0.85); // i18n-ignore: bone name
    // Left hand.
    if (c === 'melee') {
      at.set(-0.24, -0.33, -0.28).addScaledVector(Y, Math.sin(time * 1.6) * 0.004);
      f.set(0.35, 0.55, -0.7);
      palm.set(0.9, -0.1, 0.2);
      arm('Left', A.L, at, -1, 0.75, 0.75, 0.5); // i18n-ignore: bone name
      return;
    }
    if (!g) {
      const bombHeld = held === 'bomb';
      f.set(0.35, 0.1, -0.9).normalize();
      palm.set(1, bombHeld ? 0.1 : 0.4, 0.1);
      at.set(bombHeld ? -0.1 : -0.09, bombHeld ? 0 : -0.09, 0.03).applyMatrix4(holder.matrixWorld).addScaledVector(f, -0.085).addScaledVector(palm, -0.03);
      arm('Left', A.L, at, -1, 0.7, 0.7, 0.4); // i18n-ignore: bone name
      return;
    }
    const pistol = !g.butt;
    f.copy(Z).multiplyScalar(pistol ? -0.75 : -0.8).addScaledVector(X, pistol ? 0.4 : 0.45).addScaledVector(Y, pistol ? -0.3 : 0.14).normalize();
    palm.copy(pistol ? X : Y).addScaledVector(pistol ? Y : X, 0.3).normalize();
    at.set(g.left[0] + (g.mag[0] - g.left[0]) * rl.mag, g.left[1] + (g.mag[1] - g.left[1]) * rl.mag, g.left[2] + (g.mag[2] - g.left[2]) * rl.mag);
    at.applyMatrix4(holder.matrixWorld).addScaledVector(f, -0.085).addScaledVector(palm, -0.03);
    at.y -= rl.down * 0.34;
    at.x -= rl.down * 0.06;
    at.addScaledVector(Y, rl.seat * 0.02);
    arm('Left', A.L, at, -1, 0.85, 0.85, 0.6); // i18n-ignore: bone name
  }

  return {
    scene,
    camera,
    setHeld(h) {
      if (h === held) return;
      held = h;
      draw = 0;
      attach();
    },
    setTeam(t) {
      team = t;
    },
    fire() {
      if (!held || !isWeaponId(held)) return;
      const c = WEAPONS[held].cls;
      const s = c === 'sniper' || c === 'shotgun' ? 1.7 : c === 'pistol' ? 0.95 : c === 'smg' ? 0.5 : 0.72;
      back.v += 1.5 * s;
      climb.v += (c === 'pistol' ? 3.6 : 1.7) * s;
      side.v += (Math.random() - 0.5) * 2.4 * s;
      flashT = 0;
      flashLight.intensity = 5 + s * 3;
      flashMat.rotation = Math.random() * Math.PI * 2;
      const size = (c === 'pistol' ? 0.13 : c === 'smg' ? 0.15 : 0.2) * (0.8 + Math.random() * 0.5);
      flashStar.scale.set(size, size, 1);
      flashGlow.scale.set(size * 2, size * 2, 1);
      if (c !== 'melee' && gfx.particles > 0.2) {
        const e = cases[caseNext++ % cases.length] as (typeof cases)[number];
        holder.updateWorldMatrix(true, false);
        e.mesh.position.set(...GRIPS[held].eject).applyMatrix4(holder.matrixWorld);
        e.v.set(0.7 + Math.random() * 0.5, 0.9 + Math.random() * 0.4, 0.25 + Math.random() * 0.3);
        e.spin.set(Math.random() * 30, Math.random() * 30, 0);
        e.t = 0;
        e.mesh.visible = true;
      }
    },
    knife(heavy) {
      swing = 1;
      swingHeavy = heavy;
    },
    update(o) {
      camera.aspect = o.aspect;
      camera.updateProjectionMatrix();
      key.position.set(from[0], from[1], from[2]).applyQuaternion(inv.copy(o.view).invert()).multiplyScalar(4);
      const c = cls(held);
      const hip = HIP[c] ?? HIP.item!;
      draw = Math.min(1, draw + o.dt * 2.9);
      back.step(o.dt);
      climb.step(o.dt);
      side.step(o.dt);
      if (o.onGround && !wasGround) drop.v -= 0.75;
      if (!o.onGround && wasGround) drop.v += 0.3;
      wasGround = o.onGround;
      drop.step(o.dt);
      swing = Math.max(0, swing - o.dt * (swingHeavy ? 2.4 : 4));
      flashLight.intensity = Math.max(0, flashLight.intensity - o.dt * 130);
      bobT += o.dt * (o.onGround ? Math.min(1.6, o.speed / 3) * 9 : 0);
      const bob = o.onGround ? Math.min(1, o.speed / 5) : 0.15;
      sway.x += (-o.lookDX * 0.6 - sway.x) * Math.min(1, o.dt * 9);
      sway.y += (o.lookDY * 0.6 - sway.y) * Math.min(1, o.dt * 9);
      // Aim-down-sights: centre the weapon; the sniper is replaced by the scope overlay (HUD).
      const aim = c === 'melee' || c === 'item' ? 0 : o.aim;
      const e = aim * aim * (3 - 2 * aim);
      const top = held ? tops.get(held) : undefined;
      const ads: [number, number, number] = [0, -(top ?? 0.085) - 0.004, hip[2] + 0.02];
      let x = hip[0] + (ads[0] - hip[0]) * e;
      let y = hip[1] + (ads[1] - hip[1]) * e;
      let z = hip[2] + (ads[2] - hip[2]) * e;
      const free = 1 - e * 0.85;
      // Slow breathing, a figure-eight walk, and the weapon lags behind a quick look.
      x += (Math.sin(bobT) * 0.011 * bob + Math.sin(o.time * 0.9) * 0.0012 + sway.x * 0.035) * free;
      y += (-Math.abs(Math.cos(bobT)) * 0.011 * bob + Math.sin(o.time * 1.7) * 0.0018 + sway.y * 0.035) * free - o.crouch * 0.008 + drop.x * 0.5;
      z += back.x * (1 - e * 0.35);
      // Running: the weapon comes across the body. Reload: lean and lift. Draw: up from below.
      const run = Math.max(0, Math.min(1, (o.speed - 5.2) / 1)) * (1 - e) * (o.onGround ? 1 : 0.6) * (c === 'melee' || c === 'item' ? 0 : 1);
      const rl = reloadStep(o.reload);
      const d = 1 - draw * draw * (3 - 2 * draw);
      y += rl.lean * 0.035 - d * 0.3 - run * 0.03;
      x -= rl.lean * 0.035 + run * 0.03;
      rig.position.set(x, y, z);
      rig.rotation.set(
        climb.x * (1 - e * 0.55) + rl.lean * 0.2 + rl.seat * 0.05 - d * 0.7 - run * 0.16 + sway.y * 0.03,
        side.x * 0.35 + sway.x * 0.06 + rl.lean * 0.16 + run * 0.52,
        side.x * 0.5 - rl.lean * 0.42 + sway.x * 0.05 + Math.sin(bobT) * 0.014 * bob * free + run * 0.12 - (1 - e) * 0.03,
      );
      if (c === 'melee' && swing > 0) {
        const t = Math.sin((1 - swing) * Math.PI);
        rig.rotation.y += t * (swingHeavy ? 0.4 : 1.1);
        rig.rotation.x += t * (swingHeavy ? -0.9 : -0.3);
        rig.position.z -= t * 0.12;
        rig.position.x -= t * (swingHeavy ? 0.04 : 0.12);
      }
      rig.visible = !(held === 'longbow' && o.aim > 0.9);
      hold(o.reload, o.time);
      // Flash at the muzzle for about two frames.
      flashT += o.dt;
      const lit = flashT < 0.045 && rig.visible;
      flashStar.visible = lit;
      flashGlow.visible = lit;
      at.copy(muzzle).applyMatrix4(holder.matrixWorld);
      flashStar.position.copy(at);
      flashGlow.position.copy(at);
      flashLight.position.copy(at).addScaledVector(Y, 0.04);
      for (const q of cases) {
        if (!q.mesh.visible) continue;
        q.t += o.dt;
        q.v.y -= 6 * o.dt;
        q.mesh.position.addScaledVector(q.v, o.dt);
        q.mesh.rotation.x += q.spin.x * o.dt;
        q.mesh.rotation.y += q.spin.y * o.dt;
        if (q.t > 0.8) q.mesh.visible = false;
      }
    },
    muzzleView() {
      rig.updateMatrixWorld(true);
      return holder.localToWorld(muzzle.clone());
    },
    dispose() {
      for (const o of own) o.dispose();
      scene.clear();
    },
  };
}
