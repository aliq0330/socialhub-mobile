import * as THREE from 'three';

import type { MapDef, Team } from '../engine/map.ts';
import type { RemoteView } from '../engine/netclient.ts';
import type { BombWire, GrenadeWire, ItemWire } from '../engine/protocol.ts';
import { HELD } from '../engine/protocol.ts';
import type { GraphicsSettings } from '../client/settingsModel.ts';
import { createCharacters } from './characters.ts';
import type { Characters } from './characters.ts';
import { createEffects } from './effects.ts';
import type { Effects } from './effects.ts';
import { WEAPON_GLB } from './assetFiles.ts';
import { loadGlb } from './loader.ts';
import { proceduralTextures } from './textures.ts';
import { createViewModel } from './viewmodel.ts';
import type { Held, ViewModel } from './viewmodel.ts';
import { buildWorld, roofMap } from './world.ts';
import type { WorldView } from './world.ts';

/**
 * The whole NIGHTFALL picture for one frame: world, other players, first-person weapon, effects, grenades, dropped weapons and the
 * bomb. Two passes: the world with the player's camera, then the weapon on top with its own camera.
 */
export interface FrameInput {
  dt: number;
  time: number;
  eye: THREE.Vector3;
  yaw: number;
  pitch: number;
  /** Extra camera kick (recoil, landing), radians. */
  kickPitch: number;
  kickYaw: number;
  /** Field of view (vertical degrees) after zoom. */
  fov: number;
  players: { id: number; team: Team; view: RemoteView; mate: boolean }[];
  held: Held;
  speed: number;
  onGround: boolean;
  crouch: number;
  aim: number;
  reload: number;
  lookDX: number;
  lookDY: number;
  firstPerson: boolean;
  bomb: BombWire;
  grenades: GrenadeWire[];
  items: ItemWire[];
  bombBlink: number;
}

export interface NightfallView {
  camera: THREE.PerspectiveCamera;
  fx: Effects;
  world: WorldView;
  chars: Characters;
  vm: ViewModel;
  resize(w: number, h: number): void;
  render(f: FrameInput): void;
  /** Muzzle of the first-person weapon in world space (for the local flash and tracer). */
  muzzleWorld(): THREE.Vector3;
  dispose(): void;
}

export function createNightfallView(renderer: THREE.WebGLRenderer, w: number, h: number, map: MapDef, gfx: GraphicsSettings): NightfallView {
  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x0b0f16);
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(fogColor, 1.9 / gfx.viewDistance);
  const camera = new THREE.PerspectiveCamera(70, w / h, 0.05, gfx.viewDistance * 3 + 300);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  renderer.shadowMap.enabled = gfx.shadows !== 'off';
  renderer.shadowMap.type = gfx.shadows === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const world = buildWorld(map, gfx);
  scene.add(world.group);
  // Reflections: a small environment of the night sky and city glow for the wet surfaces.
  if (gfx.reflections) {
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 16, 8),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'varying vec3 vP; void main(){ vec3 n = normalize(vP); float h = n.y; vec3 c = mix(vec3(0.22,0.15,0.11), vec3(0.02,0.03,0.05), smoothstep(-0.05,0.5,h)); c += vec3(0.9,0.7,0.45) * pow(max(0.0, 1.0 - abs(h*6.0)), 6.0) * 0.6; gl_FragColor = vec4(c,1.0); }',
      }),
    );
    envScene.add(sky);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(envScene, 0.04).texture;
    scene.environment = env;
    pmrem.dispose();
    sky.geometry.dispose();
    (sky.material as THREE.Material).dispose();
  }
  const fx = createEffects(gfx.particles, roofMap(map));
  scene.add(fx.group);
  const chars = createCharacters();
  scene.add(chars.group);
  const vm = createViewModel();

  // Grenades in flight, dropped weapons, the bomb.
  const tex = proceduralTextures();
  const nadeGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const nadeMat = [new THREE.MeshStandardMaterial({ color: 0x3b4a2c, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.5 })];
  const nades = new Map<number, THREE.Mesh>();
  const itemModels = new Map<string, THREE.Object3D>();
  for (const id of Object.keys(WEAPON_GLB) as (keyof typeof WEAPON_GLB)[])
    loadGlb(WEAPON_GLB[id])
      .then((g) => itemModels.set(id, g.scene))
      .catch(() => undefined);
  const items = new Map<number, THREE.Object3D>();
  const bomb = new THREE.Group();
  {
    const brick = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.22), new THREE.MeshStandardMaterial({ color: 0x8a7a55, roughness: 0.8 }));
    brick.position.y = 0.05;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.1), new THREE.MeshStandardMaterial({ color: 0x151515 }));
    pad.position.y = 0.11;
    bomb.add(brick, pad);
  }
  const bombLight = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xff2a1a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  bombLight.scale.set(0.5, 0.5, 1);
  bombLight.position.y = 0.16;
  bomb.add(bombLight);
  bomb.visible = false;
  scene.add(bomb);

  let width = w;
  let height = h;

  return {
    camera,
    fx,
    world,
    chars,
    vm,
    resize(nw, nh) {
      width = nw;
      height = nh;
      renderer.setSize(nw, nh, false);
    },
    render(f) {
      camera.position.copy(f.eye);
      camera.rotation.set(f.pitch + f.kickPitch, f.yaw + f.kickYaw, 0);
      camera.fov = f.fov;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      for (const p of f.players) chars.pose(p.id, p.team, p.view, p.mate, f.dt);
      chars.endFrame();

      // Grenades.
      const seenN = new Set<number>();
      for (const g of f.grenades) {
        seenN.add(g[0]);
        let m = nades.get(g[0]);
        if (!m) {
          m = new THREE.Mesh(nadeGeo, nadeMat[g[1]] ?? nadeMat[0]);
          scene.add(m);
          nades.set(g[0], m);
        }
        m.position.set(g[2], g[3], g[4]);
        m.rotation.x += f.dt * 12;
      }
      for (const [id, m] of nades)
        if (!seenN.has(id)) {
          scene.remove(m);
          nades.delete(id);
        }
      // Dropped weapons.
      const seenI = new Set<number>();
      for (const it of f.items) {
        seenI.add(it[0]);
        let m = items.get(it[0]);
        if (!m) {
          const name = HELD[it[1]];
          const src = name ? itemModels.get(name) : undefined;
          if (!src) continue;
          m = src.clone();
          m.rotation.set(0, (it[0] * 1.7) % (Math.PI * 2), Math.PI / 2);
          scene.add(m);
          items.set(it[0], m);
        }
        m.position.set(it[2], it[3] + 0.05, it[4]);
      }
      for (const [id, m] of items)
        if (!seenI.has(id)) {
          scene.remove(m);
          items.delete(id);
        }
      // Bomb (dropped or planted).
      const bs = f.bomb[0];
      bomb.visible = bs === 1 || bs === 2 || bs === 3;
      if (bomb.visible) bomb.position.set(f.bomb[1], f.bomb[2], f.bomb[3]);
      bombLight.visible = bs === 2 && f.bombBlink > 0.5;

      world.update(f.dt, f.time, camera);
      fx.update(f.dt, f.time, camera);

      renderer.clear();
      renderer.render(scene, camera);
      if (f.firstPerson && f.held) {
        vm.setHeld(f.held);
        vm.update({ dt: f.dt, time: f.time, speed: f.speed, onGround: f.onGround, lookDX: f.lookDX, lookDY: f.lookDY, aim: f.aim, reload: f.reload, crouch: f.crouch, flash: 0, aspect: width / height });
        renderer.clearDepth();
        renderer.render(vm.scene, vm.camera);
      }
    },
    muzzleWorld() {
      const v = vm.muzzleView();
      // View-model camera space → main camera space: same orientation, the weapon is drawn at the eye.
      return v.applyMatrix4(camera.matrixWorld);
    },
    dispose() {
      world.dispose();
      fx.dispose();
      chars.dispose();
      vm.dispose();
      nadeGeo.dispose();
      for (const m of nadeMat) m.dispose();
      scene.environment?.dispose();
      scene.clear();
    },
  };
}
