import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { EnvironmentKind } from '../engine/tracks';
import { CAR_FILES, WORLD_FILES } from './assetFiles';

/**
 * Bundled files -> three.js objects, on phones and in browsers (the technique of the NIGHTFALL loader: GLBs without pictures through
 * GLTFLoader.parse, pictures uploaded by expo-gl straight from the Expo asset). A race keeps its own textures and frees them in
 * `dispose`: five cars and a world at full size would not fit in a phone's memory for long.
 */

/** Scale of the prefiltered reflection maps (tools/racing/build_env.mjs) and of the sky pictures (build_sky.py). */
export const ENV_SCALE = 6;
export const SKY_SCALE = 3;

export interface CarAssets {
  /** Geometry by node name: body, body_lod, well, wheel_front, wheel_rear, brake_front, brake_rear. */
  parts: Record<string, THREE.BufferGeometry[]>;
  /** Wheel hubs (left side, metres). */
  front: THREE.Vector3;
  rear: THREE.Vector3;
  colour: THREE.Texture | null;
  colourSmall: THREE.Texture | null;
  mask: THREE.Texture;
  normal: THREE.Texture | null;
}
export interface PropAssets {
  geometry: THREE.BufferGeometry;
  colour: THREE.Texture;
  lights: THREE.Texture | null;
}
export interface RacingAssets {
  env: THREE.Texture;
  sky: THREE.Texture | null;
  textures: Record<string, THREE.Texture>;
  props: Record<string, PropAssets>;
  /** The model of a car once it is loaded; null when it has none (the procedural car is drawn). */
  car(vehicleId: string): CarAssets | null;
  /** Loads another car's model (a driver met online); resolves when it can be drawn. */
  ensureCar(vehicleId: string): Promise<void>;
  dispose(): void;
}

async function assetOf(module: number): Promise<Asset> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  return asset;
}

async function loadGlb(module: number): Promise<GLTF> {
  const asset = await assetOf(module);
  const res = await fetch(asset.localUri ?? asset.uri);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = await res.arrayBuffer();
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative';
  return new Promise<GLTF>((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

interface TextureOptions {
  srgb?: boolean;
  repeat?: boolean;
  mipmaps?: boolean;
  size?: readonly [number, number];
}

async function loadTexture(module: number, { srgb = true, repeat = false, mipmaps = true, size = [1024, 1024] }: TextureOptions = {}): Promise<THREE.Texture> {
  const asset = await assetOf(module);
  let tex: THREE.Texture;
  if (Platform.OS === 'web') tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
  else {
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? size[0], height: asset.height ?? size[1] };
  }
  tex.flipY = false; // the first row of the picture is v = 0 everywhere, like in the GLBs
  tex.generateMipmaps = mipmaps;
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = mipmaps ? 4 : 1;
  tex.wrapS = tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function meshesOf(root: THREE.Object3D): Record<string, THREE.BufferGeometry[]> {
  const out: Record<string, THREE.BufferGeometry[]> = {};
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // A node with two materials becomes a group with one mesh per material.
    const name = CAR_NODES.find((n) => m.name === n || m.parent?.name === n) ?? m.name;
    (out[name] ??= []).push(m.geometry);
  });
  return out;
}
const CAR_NODES = ['body', 'body_lod', 'well', 'wheel_front', 'wheel_rear', 'brake_front', 'brake_rear'];

async function loadCar(id: string, full: boolean): Promise<CarAssets | null> {
  const f = CAR_FILES[id];
  if (!f) return null;
  const [gltf, colour, colourSmall, mask, normal] = await Promise.all([
    loadGlb(f.glb),
    full ? loadTexture(f.colour, { size: [2048, 2048] }) : null,
    full ? null : loadTexture(f.colourSmall),
    loadTexture(f.mask, { srgb: false }),
    full ? loadTexture(f.normal, { srgb: false }) : null,
  ]);
  const hub = (name: string) => {
    const v = new THREE.Vector3();
    gltf.scene.getObjectByName(name)?.getWorldPosition(v);
    return v;
  };
  const parts = meshesOf(gltf.scene);
  if (!parts.body || !parts.body_lod || !parts.wheel_front || !parts.wheel_rear) throw new Error(`car ${id}: parts missing`);
  return { parts, front: hub('wheel_front'), rear: hub('wheel_rear'), colour, colourSmall, mask, normal };
}

/**
 * Loads what one race draws. `focusId` gets the full-size pictures, every other car the small ones. `onProgress` counts files (0..1).
 */
export async function loadRacingAssets(kind: EnvironmentKind, focusVehicle: string, vehicles: readonly string[], onProgress?: (k: number) => void): Promise<RacingAssets> {
  const files = WORLD_FILES[kind];
  const cars = new Map<string, CarAssets | null>();
  const pending = new Map<string, Promise<void>>();
  let disposed = false;
  const own: { dispose(): void }[] = [];
  let done = 0,
    total = 0;
  const step = async <V>(p: Promise<V>): Promise<V> => {
    total += 1;
    const v = await p;
    done += 1;
    onProgress?.(done / total);
    return v;
  };
  const keep = <V extends { dispose(): void }>(v: V): V => {
    own.push(v);
    return v;
  };
  const addCar = (id: string, full: boolean): Promise<void> => {
    let p = pending.get(id);
    if (!p) {
      p = loadCar(id, full)
        .then((c) => {
          if (c && disposed) disposeCar(c);
          else cars.set(id, c);
        })
        // A car that cannot be read is drawn by the procedural model; the race goes on.
        .catch(() => void cars.set(id, null));
      pending.set(id, p);
    }
    return p;
  };
  const textures: Record<string, THREE.Texture> = {};
  const props: Record<string, PropAssets> = {};
  const jobs: Promise<unknown>[] = [];
  for (const [name, module] of Object.entries(files.textures)) {
    const data = name === 'asphalt';
    jobs.push(step(loadTexture(module, { srgb: !data, repeat: !name.startsWith('tree'), size: name.startsWith('tree') ? [512, 1024] : [1024, 1024] }).then((t) => void (textures[name] = keep(t)))));
  }
  for (const [name, f] of Object.entries(files.props)) {
    jobs.push(
      step(
        Promise.all([loadGlb(f.glb), loadTexture(f.colour), f.lights ? loadTexture(f.lights) : null]).then(([g, colour, lights]) => {
          let geometry: THREE.BufferGeometry | null = null;
          g.scene.traverse((o) => {
            if (!geometry && (o as THREE.Mesh).isMesh) geometry = (o as THREE.Mesh).geometry;
          });
          if (!geometry) throw new Error(`prop ${name}: no mesh`);
          keep(colour);
          if (lights) keep(lights);
          props[name] = { geometry: keep(geometry as THREE.BufferGeometry), colour, lights };
        }),
      ),
    );
  }
  jobs.push(step(addCar(focusVehicle, true)));
  for (const v of new Set(vehicles)) if (v !== focusVehicle) jobs.push(step(addCar(v, false)));
  const [env, sky] = await Promise.all([step(loadTexture(files.env, { mipmaps: false, size: [768, 1024] })), files.sky ? step(loadTexture(files.sky, { srgb: false, mipmaps: false, repeat: true, size: [4096, 1024] })) : null, ...jobs]);
  env.mapping = THREE.CubeUVReflectionMapping;
  keep(env);
  if (sky) {
    sky.wrapT = THREE.ClampToEdgeWrapping;
    keep(sky);
  }
  return {
    env,
    sky,
    textures,
    props,
    car: (id) => cars.get(id) ?? null,
    ensureCar: (id) => addCar(id, false),
    dispose() {
      disposed = true;
      for (const o of own) o.dispose();
      for (const c of cars.values()) if (c) disposeCar(c);
      cars.clear();
    },
  };
}

function disposeCar(c: CarAssets): void {
  for (const list of Object.values(c.parts)) for (const g of list) g.dispose();
  c.colour?.dispose();
  c.colourSmall?.dispose();
  c.mask.dispose();
  c.normal?.dispose();
}
