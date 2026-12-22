import * as THREE from 'three';

import { applyPreset, defaultSettings } from '../../../src/features/games/games/nightfall/client/settingsModel.ts';
import { INDUSTRIAL_DISTRICT } from '../../../src/features/games/games/nightfall/engine/map.ts';
import type { Team } from '../../../src/features/games/games/nightfall/engine/map.ts';
import type { RemoteView } from '../../../src/features/games/games/nightfall/engine/netclient.ts';
import { HELD, PF } from '../../../src/features/games/games/nightfall/engine/protocol.ts';
import { createCharacters } from '../../../src/features/games/games/nightfall/render/characters.ts';
import type { Characters } from '../../../src/features/games/games/nightfall/render/characters.ts';
import { filesPending } from '../../../src/features/games/games/nightfall/render/loader.ts';
import { createViewModel } from '../../../src/features/games/games/nightfall/render/viewmodel.ts';
import type { Held, ViewModel } from '../../../src/features/games/games/nightfall/render/viewmodel.ts';

/** The page behind poses.cjs: soldiers and first-person hands in plain light, one case at a time. */
export interface Case {
  /** Soldier number: even / odd picks the model of the team. */
  id: number;
  team: Team;
  held: string;
  /** Move forward / to the right, m/s. */
  go?: [number, number];
  crouch?: number;
  pitch?: number;
  flags?: (keyof typeof PF)[];
  /** Seconds played before the picture. */
  after: number;
  /** Where the camera stands around the soldier (degrees, 0 = in front) and how high. */
  from?: number;
  close?: boolean;
  /** Camera place and the point it looks at (the soldier stands at 0,0,0 and looks toward +z; its left is +x). */
  eye?: [number, number, number];
  at?: [number, number, number];
}
export interface HandCase { team: Team; held: string; aim?: number; reload?: number; speed?: number; fired?: number; eye?: [number, number, number]; at?: [number, number, number]; fov?: number }

const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const page = window as unknown as Record<string, unknown>;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 50);
let renderer: THREE.WebGLRenderer;
let chars: Characters;
let vm: ViewModel;
let W = 0;
let H = 0;
let next = 1000;

/** The game's surfaces read the baked light of a map; here the shape is what matters. */
const plain = new Map<THREE.Material, THREE.MeshStandardMaterial>();
function daylight(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!m.isMesh || !mat?.isMaterial || mat instanceof THREE.MeshBasicMaterial || mat.userData.plain) return;
    let p = plain.get(mat);
    if (!p) {
      p = new THREE.MeshStandardMaterial({ map: mat.map ?? null, normalMap: mat.normalMap ?? null, vertexColors: mat.vertexColors, color: mat.map ? 0xffffff : mat.color, roughness: 0.75 });
      p.userData.plain = true;
      plain.set(mat, p);
    }
    m.material = p;
  });
}
const lamps = () => {
  const g = new THREE.Group();
  const k = new THREE.DirectionalLight(0xffffff, 2.6);
  k.position.set(2, 3, 2.5);
  const b = new THREE.DirectionalLight(0xbfd4ff, 1.6);
  b.position.set(-3, 2, -2);
  g.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.6), k, b);
  return g;
};

page.start = async (w: number, h: number) => {
  [W, H] = [w, h];
  renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true, antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.autoClear = false;
  const gfx = { ...applyPreset(defaultSettings('ios').graphics, 'medium'), shadows: 'off' as const };
  chars = createCharacters(gfx);
  vm = createViewModel(gfx, INDUSTRIAL_DISTRICT);
  vm.scene.add(lamps());
  scene.background = new THREE.Color(0x9aa4ae);
  const floor = new THREE.GridHelper(6, 12, 0x5a636c, 0x7d8790);
  scene.add(lamps(), floor, chars.group);
  for (let i = 0; i < 600 && (i < 3 || filesPending() > 0); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 200));
  if (chars.error) throw new Error(chars.error);
};

page.soldier = (c: Case) => {
  const id = (next += 2) + (c.id % 2);
  const flags = (c.flags ?? []).reduce((f, k) => f | PF[k], PF.ALIVE | (c.flags?.includes('ON_GROUND') ? 0 : PF.ON_GROUND)) as number;
  const v = { tick: 0, x: 0, y: 0, z: 0, yaw: Math.PI, pitch: c.pitch ?? 0, crouch: c.crouch ?? 0, flags, held: HELD.indexOf(c.held as (typeof HELD)[number]), hp: 100, vx: -(c.go?.[1] ?? 0), vz: c.go?.[0] ?? 0, stale: 0 } as RemoteView;
  const a = ((c.from ?? 35) * Math.PI) / 180;
  const r = c.close ? 1.7 : 3.6;
  const mid = c.close ? (c.crouch ? 0.95 : 1.35) : 0.95;
  camera.position.set(Math.sin(a) * r, mid + 0.15, Math.cos(a) * r);
  camera.lookAt(0, mid, 0);
  if (c.eye && c.at) {
    camera.position.set(...c.eye);
    camera.lookAt(...c.at);
  }
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  for (let i = 0; i < Math.round(c.after * 60); i++) {
    chars.begin(camera);
    chars.pose(id, c.team, v, false, 1 / 60);
    chars.endFrame();
  }
  daylight(chars.group);
  renderer.clear();
  renderer.render(scene, camera);
  return canvas.toDataURL('image/jpeg', 0.9);
};

page.hands = (c: HandCase) => {
  vm.setTeam(c.team);
  vm.setHeld(null);
  vm.setHeld(c.held as Held);
  const step = () => vm.update({ dt: 1 / 60, time: 1, speed: c.speed ?? 0, onGround: true, lookDX: 0, lookDY: 0, aim: c.aim ?? 0, reload: c.reload ?? -1, crouch: 0, aspect: W / H, view: new THREE.Quaternion() });
  for (let i = 0; i < 90; i++) step();
  if (c.fired) {
    vm.fire();
    for (let i = 0; i < c.fired; i++) step();
  }
  daylight(vm.scene);
  vm.camera.position.set(...(c.eye ?? ([0, 0, 0] as const)));
  vm.camera.rotation.set(0, 0, 0);
  if (c.at) vm.camera.lookAt(...c.at);
  vm.camera.fov = c.fov ?? 54;
  vm.camera.updateProjectionMatrix();
  vm.scene.background = new THREE.Color(0x9aa4ae);
  renderer.clear();
  renderer.render(vm.scene, vm.camera);
  return canvas.toDataURL('image/jpeg', 0.9);
};
page.ready = true;
