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
import { MAP_FILES, WEAPON_GLB } from './assetFiles.ts';
import { showingAll } from '../../../kit/stage/warm.ts';
import { createPost } from './post.ts';
import { loadPicture } from './loader.ts';
import { lookOf } from './looks.ts';
import { skyGlsl } from './sky.ts';
import { loadWeapon } from './weaponLook.ts';
import { proceduralTextures } from './textures.ts';
import { createViewModel } from './viewmodel.ts';
import type { Held, ViewModel } from './viewmodel.ts';
import { buildWorld, roofMap } from './world.ts';
import type { WorldView } from './world.ts';

/**
 * The whole NIGHTFALL picture for one frame: world, other players, first-person weapon, effects, grenades, dropped weapons and the
 * bomb. Two passes: the world with the player's camera, then the weapon on top with its own camera; then the finishing pass (`post.ts`)
 * when the settings and the phone allow it.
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
  /** Head tilt (hits, landing), radians. */
  roll: number;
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
  /** Whose hands are drawn. */
  team: Team;
  /** 0..1: how hard the player was just hit, how low the health is, a kill just made, a close explosion. */
  hurt: number;
  dirX: number;
  dirY: number;
  low: number;
  kill: number;
  white: number;
}

export interface NightfallView {
  camera: THREE.PerspectiveCamera;
  fx: Effects;
  /** False where the phone cannot do the finishing pass (the HUD then shows the damage tint). */
  finishing: boolean;
  world: WorldView;
  chars: Characters;
  vm: ViewModel;
  resize(w: number, h: number): void;
  /** Draws the world with this share of the sharpness (each side) and stretches it in the finishing pass; false where there is no such pass. */
  setPicture(share: number): boolean;
  /** Less to work out per frame (0 = everything), without building anything again. */
  setWork(step: number): void;
  /** Draws everything there is once, hidden or behind the camera, so that nothing is compiled or sent in the middle of a fight. */
  warm(f: FrameInput): void;
  /** 0..1 (0.5 = as designed); may change without rebuilding the view. */
  setBrightness(v: number): void;
  render(f: FrameInput): void;
  /** Muzzle of the first-person weapon in world space (for the local flash and tracer). */
  muzzleWorld(): THREE.Vector3;
  dispose(): void;
}

export function createNightfallView(renderer: THREE.WebGLRenderer, w: number, h: number, map: MapDef, gfx: GraphicsSettings, finish?: string): NightfallView {
  const scene = new THREE.Scene();
  // Nothing here ever moves as a whole: with this off, only what did move is worked out again each frame.
  scene.matrixAutoUpdate = false;
  const look = lookOf(map);
  const EXPOSURE = look.exposure;
  const fogColor = new THREE.Color().setRGB(...(look.fog as [number, number, number]));
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(fogColor, look.fogDensity / gfx.viewDistance);
  const camera = new THREE.PerspectiveCamera(70, w / h, 0.05, gfx.viewDistance * 3 + 300);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  renderer.shadowMap.enabled = gfx.shadows !== 'off';
  renderer.shadowMap.type = gfx.shadows === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  let exposure = EXPOSURE;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const world = buildWorld(map, gfx);
  scene.add(world.group);
  // Reflections: a small environment of the sky and what lies below it.
  let dropEnv = (): void => undefined;
  let vm: ViewModel | null = null;
  if (gfx.reflections) {
    const envScene = new THREE.Scene();
    const uniforms = { pano: { value: null as THREE.Texture | null }, on: { value: 0 } };
    const u = (x: readonly number[]) => x.map((n) => n.toFixed(3)).join(', ');
    const evening = look.sky === 'evening';
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        toneMapped: false,
        uniforms,
        vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        // Below the horizon the ground; in the evening a warm belt of lamps. The sun is left out: it is a light of its own.
        fragmentShader: `uniform sampler2D pano; uniform float on; varying vec3 vP; ${skyGlsl(map)} // i18n-ignore: shader code
          void main(){ vec3 n = normalize(vP); vec3 c = nfSkyColor(normalize(vec3(n.x, max(n.y, 0.01), n.z)), pano, on, 0.0, 0.0);
          c = mix(${evening ? 'c' : 'min(c, vec3(2.0))'}, vec3(${u(look.under)}), smoothstep(0.02, -0.12, n.y)); ${evening ? 'c += vec3(0.7, 0.42, 0.2) * pow(max(0.0, 1.0 - abs(n.y * 5.0)), 6.0) * 0.5;' : ''} gl_FragColor = vec4(c, 1.0); }`,
      }),
    );
    envScene.add(sky);
    let old: THREE.WebGLRenderTarget | null = null;
    const make = () => {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const made = pmrem.fromScene(envScene, 0.04);
      pmrem.dispose();
      old?.dispose();
      old = made;
      scene.environment = made.texture;
      if (vm) vm.scene.environment = made.texture;
    };
    let gone = false;
    dropEnv = () => {
      gone = true;
      old?.dispose();
      sky.geometry.dispose();
      (sky.material as THREE.Material).dispose();
    };
    make();
    // A photographed sky comes a little later (still behind the curtain): the reflections are made again with it.
    if (!evening && (map.id === 'bazaar' || map.id === 'glacier'))
      loadPicture(MAP_FILES[map.id].panorama, true)
        .then((t) => {
          if (gone) return;
          uniforms.pano.value = t;
          uniforms.on.value = 1;
          const was = renderer.getRenderTarget();
          make();
          renderer.setRenderTarget(was);
        })
        .catch(() => undefined);
  }
  const fx = createEffects(gfx.particles, roofMap(map), look, gfx.dynamicLights >= 6 ? 3 : gfx.dynamicLights >= 4 ? 2 : 1);
  scene.add(fx.group);
  const chars = createCharacters(gfx);
  scene.add(chars.group);
  const hands = createViewModel(gfx, map, finish);
  vm = hands;
  hands.scene.environment = scene.environment;
  const post = gfx.effects ? createPost(renderer, w, h, look.grade) : null;

  // Grenades in flight, dropped weapons, the bomb.
  const tex = proceduralTextures();
  const nadeGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const nadeMat = [new THREE.MeshStandardMaterial({ color: 0x3b4a2c, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x8a8f94, roughness: 0.5 })];
  const nades = new Map<number, THREE.Mesh>();
  const itemModels = new Map<string, THREE.Object3D>();
  for (const id of Object.keys(WEAPON_GLB) as (keyof typeof WEAPON_GLB)[])
    loadWeapon(id, 'object', gfx.effects)
      .then((g) => itemModels.set(id, g))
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

  let calm = false;
  let drawn = 0;
  if (world.moon.castShadow) world.moon.shadow.autoUpdate = false;

  const flight = new THREE.Vector3();
  const seenN = new Set<number>();
  const seenI = new Set<number>();
  let width = w;
  let height = h;
  let share = 1;
  const fitPost = () => post?.resize(Math.max(8, Math.round(width * share)), Math.max(8, Math.round(height * share)));

  const update = (f: FrameInput): void => {
    camera.position.copy(f.eye);
    camera.rotation.set(f.pitch + f.kickPitch, f.yaw + f.kickYaw, f.roll);
    camera.fov = f.fov;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    chars.begin(camera);
    for (const p of f.players) chars.pose(p.id, p.team, p.view, p.mate, f.dt);
    chars.endFrame();

    // Grenades.
    seenN.clear();
    for (const g of f.grenades) {
      seenN.add(g[0]);
      let m = nades.get(g[0]);
      flight.set(g[2], g[3], g[4]);
      if (!m) {
        m = new THREE.Mesh(nadeGeo, nadeMat[g[1]] ?? nadeMat[0]);
        m.position.copy(flight);
        scene.add(m);
        nades.set(g[0], m);
      }
      // The server tells the place 30 times a second: glide there instead of jumping.
      m.position.lerp(flight, 1 - Math.exp(-f.dt * 28));
      m.rotation.x += f.dt * 12;
    }
    for (const [id, m] of nades)
      if (!seenN.has(id)) {
        scene.remove(m);
        nades.delete(id);
      }
    // Dropped weapons.
    seenI.clear();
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
    if (f.firstPerson && f.held) {
      hands.setTeam(f.team);
      hands.setHeld(f.held);
      hands.update({ dt: f.dt, time: f.time, speed: f.speed, onGround: f.onGround, lookDX: f.lookDX, lookDY: f.lookDY, aim: f.aim, reload: f.reload, crouch: f.crouch, aspect: width / height, view: camera.quaternion });
    }
  };
  const paint = (f: FrameInput): void => {
    // The moon's shadows are drawn again every second picture (every third when the phone needs a rest): nobody walks fast enough to tell.
    world.prepare(renderer);
    if (world.moon.castShadow) world.moon.shadow.needsUpdate = drawn % (calm ? 3 : 2) === 0;
    drawn++;
    renderer.toneMappingExposure = exposure * 1.3;
    if (post) renderer.setRenderTarget(post.target);
    renderer.clear();
    renderer.render(scene, camera);
    if (f.firstPerson && f.held) {
      renderer.clearDepth();
      renderer.render(hands.scene, hands.camera);
    }
    if (post) {
      renderer.setRenderTarget(null);
      post.finish({ exposure, time: f.time, hurt: f.hurt, dirX: f.dirX, dirY: f.dirY, low: f.low, kill: f.kill, white: f.white });
    }
  };

  return {
    camera,
    fx,
    finishing: post !== null,
    world,
    chars,
    vm: hands,
    resize(nw, nh) {
      width = nw;
      height = nh;
      renderer.setSize(nw, nh, false);
      fitPost();
    },
    setPicture(k) {
      if (!post) return false;
      if (k !== share) {
        share = k;
        fitPost();
      }
      return true;
    },
    setWork(step) {
      chars.setSparing(step > 0);
      fx.setSparing(step > 0);
      calm = step > 1;
    },
    warm(f) {
      // The pieces that come and go: one of each has to be there to be drawn.
      const own = new THREE.Group();
      own.add(new THREE.Mesh(nadeGeo, nadeMat[0]), new THREE.Mesh(nadeGeo, nadeMat[1]));
      own.position.copy(f.eye);
      update(f);
      scene.add(own);
      showingAll(scene, () => showingAll(hands.scene, () => paint(f)));
      scene.remove(own);
    },
    setBrightness(v) {
      exposure = Math.pow(2, (v - 0.5) * 2.4) * EXPOSURE;
    },
    render(f) {
      update(f);
      paint(f);
    },
    muzzleWorld() {
      const v = hands.muzzleView();
      // View-model camera space → main camera space: same orientation, the weapon is drawn at the eye.
      return v.applyMatrix4(camera.matrixWorld);
    },
    dispose() {
      world.dispose();
      fx.dispose();
      chars.dispose();
      hands.dispose();
      post?.dispose();
      nadeGeo.dispose();
      for (const m of nadeMat) m.dispose();
      dropEnv();
      scene.clear();
    },
  };
}
