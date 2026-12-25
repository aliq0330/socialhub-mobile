import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { packedBytes, packedPicture, RACING_PACKS } from '@/core/packs';

import type { EnvironmentKind } from '../engine/tracks';
import { CAR_FILES, WORLD_FILES } from './assetFiles';

/**
 * Bundled files -> three.js objects, on phones and in browsers (the technique of the NIGHTFALL loader: GLBs without pictures through
 * GLTFLoader.parse, pictures uploaded by expo-gl from a file). A race keeps its own textures and frees them in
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
/** A model of the scenery: the detailed one and, for what is seen from far away, the plain one. */
export interface ModelAssets {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry | null;
}
export interface RacingAssets {
  env: THREE.Texture;
  sky: THREE.Texture;
  textures: Record<string, THREE.Texture>;
  models: Record<string, ModelAssets>;
  colour: THREE.Texture;
  lights: THREE.Texture | null;
  people: THREE.Texture;
  plants: THREE.Texture;
  /** The model of a car once it is loaded; null when it has none (the procedural car is drawn). */
  car(vehicleId: string): CarAssets | null;
  /** Loads another car's model (a driver met online); resolves when it can be drawn. */
  ensureCar(vehicleId: string): Promise<void>;
  dispose(): void;
}

async function loadGlb(file: string): Promise<GLTF> {
  const bytes = await packedBytes(RACING_PACKS, file);
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative';
  return new Promise<GLTF>((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

interface TextureOptions {
  srgb?: boolean;
  repeat?: boolean;
  mipmaps?: boolean;
}

/** The files keep whole numbers with a scale on the node (a third of the size); the scenery is placed with plain metres. */
function inMetres(g: THREE.BufferGeometry, node: THREE.Matrix4): THREE.BufferGeometry {
  const from = g.getAttribute('position');
  const e = node.elements;
  const to = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) {
    to[i * 3] = from.getX(i) * e[0]! + e[12]!;
    to[i * 3 + 1] = from.getY(i) * e[5]! + e[13]!;
    to[i * 3 + 2] = from.getZ(i) * e[10]! + e[14]!;
  }
  g.setAttribute('position', new THREE.BufferAttribute(to, 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

async function loadTexture(file: string, { srgb = true, repeat = false, mipmaps = true }: TextureOptions = {}): Promise<THREE.Texture> {
  const source = await packedPicture(RACING_PACKS, file);
  let tex: THREE.Texture;
  if (Platform.OS === 'web') tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
  else {
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: { localUri: source.uri }, width: source.width, height: source.height };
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
    full ? loadTexture(f.colour) : null,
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

/** One car with the reflections of the evening city, for the showroom of the store. */
export async function loadCarOnly(id: string): Promise<{ car: CarAssets; env: THREE.Texture; dispose(): void }> {
  const [car, env] = await Promise.all([loadCar(id, true), loadTexture(WORLD_FILES.city.env, { mipmaps: false })]);
  if (!car) throw new Error(`car ${id}: no model`);
  env.mapping = THREE.CubeUVReflectionMapping;
  return { car, env, dispose() { disposeCar(car); env.dispose(); } };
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
  const models: Record<string, ModelAssets> = {};
  const jobs: Promise<unknown>[] = [];
  for (const [name, file] of Object.entries(files.textures)) {
    const data = name === 'asphalt';
    jobs.push(step(loadTexture(file, { srgb: !data, repeat: true }).then((t) => void (textures[name] = keep(t)))));
  }
  jobs.push(
    step(
      loadGlb(files.models).then((g) => {
        const all: Record<string, THREE.BufferGeometry> = {};
        g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) all[o.userData.name ?? o.name] = keep(inMetres((o as THREE.Mesh).geometry, o.matrixWorld));
        });
        for (const [name, near] of Object.entries(all)) if (!name.endsWith('.1')) models[name] = { near, far: all[`${name}.1`] ?? null };
      }),
    ),
  );
  const picture = (file: string) => step(loadTexture(file).then(keep));
  jobs.push(step(addCar(focusVehicle, true)));
  for (const v of new Set(vehicles)) if (v !== focusVehicle) jobs.push(step(addCar(v, false)));
  const [env, sky, colour, lights, people, plants] = await Promise.all([
    step(loadTexture(files.env, { mipmaps: false })),
    step(loadTexture(files.sky, { srgb: false, mipmaps: false, repeat: true })),
    picture(files.colour),
    files.lights ? picture(files.lights) : null,
    picture(files.people),
    picture(files.plants),
    ...jobs,
  ]);
  env.mapping = THREE.CubeUVReflectionMapping;
  keep(env);
  sky.wrapT = THREE.ClampToEdgeWrapping;
  keep(sky);
  return {
    env,
    sky,
    textures,
    models,
    colour,
    lights,
    people,
    plants,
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
