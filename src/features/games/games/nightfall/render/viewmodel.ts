import * as THREE from 'three';

import type { WeaponId } from '../engine/weapons.ts';
import { WEAPONS } from '../engine/weapons.ts';
import { WEAPON_GLB } from './assetFiles.ts';
import { loadGlb } from './loader.ts';

/**
 * First-person weapon: the real weapon model in gloved hands, drawn in its own pass (never clips into walls). Movement bob, look sway,
 * the visible recoil kick, reload (magazine dip / shell loading / bolt), draw from below on a weapon change, knife slashes, the held
 * grenade and the bomb, and the aim-down-sights pose. The muzzle position goes back to the stage for flashes and tracers.
 */
export type Held = WeaponId | 'he' | 'smoke' | 'bomb' | null;

export interface ViewModel {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  setHeld(h: Held): void;
  /** One shot fired (kick + flash light). */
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
    flash: number;
    aspect: number;
  }): void;
  /** Muzzle position in view space (x right, y up, z forward negative). */
  muzzleView(): THREE.Vector3;
  dispose(): void;
}

const HIP: Record<string, [number, number, number]> = {
  rifle: [0.17, -0.2, -0.42],
  smg: [0.16, -0.19, -0.38],
  sniper: [0.17, -0.2, -0.46],
  shotgun: [0.17, -0.2, -0.44],
  pistol: [0.14, -0.16, -0.36],
  melee: [0.15, -0.17, -0.34],
  item: [0.18, -0.22, -0.36],
};

export function createViewModel(): ViewModel {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.01, 10);
  scene.add(new THREE.HemisphereLight(0x9aa8c8, 0x302820, 2.2));
  const key = new THREE.DirectionalLight(0xffe0c0, 1.8);
  key.position.set(1, 2, 1);
  scene.add(key);
  const flashLight = new THREE.PointLight(0xffb060, 0, 3, 2);
  flashLight.position.set(0.15, -0.1, -0.8);
  scene.add(flashLight);

  const rig = new THREE.Group();
  scene.add(rig);
  const holder = new THREE.Group();
  rig.add(holder);

  // Gloved hands and forearms: simple shapes in gear colours (no arm model is part of the licensed assets). Each forearm runs from
  // the hand back toward the bottom corner of the screen, as a real arm would.
  const glove = new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 0.85 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x4a5060, roughness: 0.9 });
  const cuff = new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.8 });
  const makeArm = (side: 1 | -1) => {
    const g = new THREE.Group();
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.1), glove);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.07, 0.09), glove);
    fingers.position.set(-0.045 * side, 0.01, -0.01);
    g.add(hand, fingers);
    const dir = new THREE.Vector3(0.22 * side, -0.32, 0.5).normalize();
    const len = 0.42;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, len, 10), sleeve);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    arm.position.copy(dir).multiplyScalar(len / 2 + 0.05);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.035, 10), cuff);
    band.quaternion.copy(arm.quaternion);
    band.position.copy(dir).multiplyScalar(0.06);
    g.add(arm, band);
    return g;
  };
  const rightHand = makeArm(1);
  const leftHand = makeArm(-1);
  holder.add(rightHand, leftHand);

  const models = new Map<string, THREE.Object3D>();
  const tops = new Map<string, number>();
  for (const id of Object.keys(WEAPON_GLB) as (keyof typeof WEAPON_GLB)[])
    loadGlb(WEAPON_GLB[id])
      .then((g) => {
        const m = g.scene.clone();
        m.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) mesh.frustumCulled = false;
        });
        models.set(id, m);
        // Top of the weapon: aiming down the sights puts it just under the centre of the screen.
        const box = new THREE.Box3().setFromObject(m);
        tops.set(id, box.max.y);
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

  let held: Held = null;
  let current: THREE.Object3D | null = null;
  let draw = 1;
  let kick = 0;
  let kickRot = 0;
  let swing = 0;
  let swingHeavy = false;
  let bobT = 0;
  const sway = new THREE.Vector2();
  const muzzle = new THREE.Vector3(0, 0, -0.5);
  const tmp = new THREE.Vector3();

  const cls = (h: Held): string => {
    if (!h) return 'item';
    if (h === 'he' || h === 'smoke' || h === 'bomb') return 'item';
    return WEAPONS[h].cls;
  };

  function attach(): void {
    if (current) holder.remove(current);
    current = null;
    if (!held) return;
    if (held === 'he') current = he;
    else if (held === 'smoke') current = smoke;
    else if (held === 'bomb') current = bomb;
    else current = models.get(held) ?? null;
    if (current) holder.add(current);
    // Hands: right on the grip, left under the front of the weapon (or both on the item).
    const c = cls(held);
    rightHand.position.set(0.0, -0.06, 0.03);
    rightHand.rotation.set(0.15, 0, 0);
    rightHand.visible = true;
    leftHand.visible = c !== 'melee';
    if (c === 'pistol') leftHand.position.set(-0.035, -0.07, 0.05);
    else if (c === 'item') leftHand.position.set(-0.1, -0.06, 0.06);
    else leftHand.position.set(-0.01, -0.06, -0.2);
    leftHand.rotation.set(0.1, 0.2, 0.15);
    holder.rotation.set(c === 'melee' ? 0.55 : 0, c === 'melee' ? 0.45 : 0, c === 'melee' ? -0.35 : 0);
    const m = held && held in WEAPON_GLB ? WEAPONS[held as WeaponId] : null;
    if (m) {
      const len = { volk: 0.4664, talon: 0.4704, hornet: 0.2976, longbow: 0.7072, breacher: 0.67, viper: 0.148, judge: 0.2022, knife: 0.25 }[m.id];
      muzzle.set(0, 0.04, -len);
    } else muzzle.set(0, 0, -0.1);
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
    fire() {
      if (!held || held === 'he' || held === 'smoke' || held === 'bomb') return;
      const def = WEAPONS[held as WeaponId];
      const strength = def.cls === 'sniper' || def.cls === 'shotgun' ? 1 : def.cls === 'pistol' ? 0.6 : 0.45;
      kick = Math.min(1.4, kick + strength);
      kickRot = Math.min(1.4, kickRot + strength);
      flashLight.intensity = 6;
    },
    knife(heavy) {
      swing = 1;
      swingHeavy = heavy;
    },
    update(o) {
      camera.aspect = o.aspect;
      camera.updateProjectionMatrix();
      const c = cls(held);
      const hip = HIP[c] ?? HIP.item!;
      draw = Math.min(1, draw + o.dt * 3.2);
      kick = Math.max(0, kick - o.dt * 9 * Math.max(0.3, kick));
      kickRot = Math.max(0, kickRot - o.dt * 7);
      swing = Math.max(0, swing - o.dt * (swingHeavy ? 2.4 : 4));
      flashLight.intensity = Math.max(0, flashLight.intensity - o.dt * 80) + o.flash * 4;
      bobT += o.dt * (o.onGround ? Math.min(1.6, o.speed / 3) * 9 : 0);
      const bob = o.onGround ? Math.min(1, o.speed / 5) : 0.2;
      sway.x += (-o.lookDX * 0.6 - sway.x) * Math.min(1, o.dt * 10);
      sway.y += (o.lookDY * 0.6 - sway.y) * Math.min(1, o.dt * 10);
      // Aim-down-sights: centre the weapon; the sniper is replaced by the scope overlay (HUD).
      const aim = c === 'melee' || c === 'item' ? 0 : o.aim;
      const top = held ? tops.get(held) : undefined;
      const ads: [number, number, number] = [0, -(top ?? 0.085) - 0.004, hip[2] + 0.02];
      let x = hip[0] + (ads[0] - hip[0]) * aim;
      let y = hip[1] + (ads[1] - hip[1]) * aim;
      let z = hip[2] + (ads[2] - hip[2]) * aim;
      const bobK = 1 - aim * 0.85;
      x += Math.sin(bobT) * 0.012 * bob * bobK + sway.x * 0.04 * bobK;
      y += -Math.abs(Math.cos(bobT)) * 0.01 * bob * bobK + sway.y * 0.04 * bobK - o.crouch * 0.01;
      z += kick * 0.05;
      // Reload: dip and roll; draw: come up from below.
      const r = o.reload >= 0 ? Math.sin(Math.min(1, o.reload) * Math.PI) : 0;
      y -= r * 0.09 + (1 - draw) * 0.3;
      rig.position.set(x, y, z);
      rig.rotation.set(kickRot * 0.09 + r * 0.25 - (1 - draw) * 0.6, sway.x * 0.05, -r * 0.5 + sway.x * 0.03);
      if (c === 'melee' && swing > 0) {
        const t = 1 - swing;
        rig.rotation.y += Math.sin(t * Math.PI) * (swingHeavy ? 0.4 : 1.1);
        rig.rotation.x += Math.sin(t * Math.PI) * (swingHeavy ? -0.9 : -0.3);
        rig.position.z -= Math.sin(t * Math.PI) * 0.12;
      }
      rig.visible = !(held === 'longbow' && o.aim > 0.9);
    },
    muzzleView() {
      rig.updateMatrixWorld(true);
      tmp.copy(muzzle);
      return holder.localToWorld(tmp.clone());
    },
    dispose() {
      scene.clear();
    },
  };
}
