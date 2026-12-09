import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import { ANIMATION_FILE, CHARACTER_FILES } from './characterAssets';
import { clipFor, isPartVisible, scaleHipTrack, type CharacterId, type ClipName, type OutfitId } from './characterSpec';

/**
 * Loads photo-real characters (skinned GLB models) and their animation clips for the 3D view.
 *
 * STATUS: verified in a desktop browser only. On a phone this path has never run: it relies on (a) Three.js's glTF parser
 * working on React Native, (b) expo-gl accepting a skinned-mesh bone texture, and (c) expo-gl accepting an Expo asset as
 * texture data (the technique `expo-three` uses). Any of them can fail; callers must catch and fall back.
 *
 * The GLBs carry NO textures (the glTF image decoder needs browser objects React Native lacks). Textures are separate
 * JPEG/PNG files attached to the right meshes by name, through the graphics context.
 */
export interface CharacterTemplate {
  id: CharacterId;
  scene: THREE.Object3D;
  textures: Map<string, THREE.Texture>;
  meshNames: string[];
  /** Triangles of the meshes visible in each outfit, for the on-screen stats. */
  trianglesByMesh: Map<string, number>;
}

export interface AnimationSet {
  clips: Map<ClipName, THREE.AnimationClip>;
  hipRest: THREE.Vector3 | null;
}

async function assetUri(module: number): Promise<string> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  return asset.localUri ?? asset.uri;
}

export async function readBytes(module: number): Promise<ArrayBuffer> {
  const res = await fetch(await assetUri(module));
  if (!res.ok) throw new Error(`Could not read a character file (HTTP ${res.status})`);
  return res.arrayBuffer();
}

/** Three's glTF parser reads `navigator.userAgent` unguarded; React Native does not define it. */
function ensureUserAgent(): void {
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative';
}

export async function parseGlb(bytes: ArrayBuffer): Promise<GLTF> {
  ensureUserAgent();
  return new Promise((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

export async function makeTexture(module: number): Promise<THREE.Texture> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
  } else {
    // Same technique as expo-three: hand the Expo asset itself to gl.texImage2D (expo-gl uploads it natively).
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? 256, height: asset.height ?? 256 };
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  tex.flipY = false; // glTF uv origin is top-left
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export async function loadAnimations(): Promise<AnimationSet> {
  const gltf = await parseGlb(await readBytes(ANIMATION_FILE));
  const clips = new Map<ClipName, THREE.AnimationClip>();
  for (const c of gltf.animations) clips.set(c.name as ClipName, c);
  let hipRest: THREE.Vector3 | null = null;
  gltf.scene.traverse((n) => {
    if (n.name === 'mixamorigHips') hipRest = n.position.clone();
  });
  return { clips, hipRest };
}

export async function loadCharacter(id: CharacterId): Promise<CharacterTemplate> {
  const files = CHARACTER_FILES[id];
  const gltf = await parseGlb(await readBytes(files.glb));
  const textures = new Map<string, THREE.Texture>();
  await Promise.all(
    Object.entries(files.textures).map(async ([name, mod]) => {
      textures.set(name, await makeTexture(mod));
    }),
  );
  const meshNames: string[] = [];
  const trianglesByMesh = new Map<string, number>();
  gltf.scene.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    meshNames.push(mesh.name);
    const g = mesh.geometry;
    trianglesByMesh.set(mesh.name, (g.index ? g.index.count : g.attributes.position!.count) / 3);
    const entry = files.manifest.nodes[mesh.name];
    const map = textures.get(mesh.name) ?? null;
    mesh.material = new THREE.MeshLambertMaterial({
      map,
      side: entry?.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      alphaTest: entry?.alphaMode === 'MASK' ? entry.alphaCutoff : 0,
    });
    mesh.frustumCulled = false; // skinned bounds are unreliable
  });
  return { id, scene: gltf.scene, textures, meshNames, trianglesByMesh };
}

export interface CharacterInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  setOutfit(outfit: OutfitId): number;
  play(clip: ClipName, opts?: { loop?: boolean; timeScale?: number }): void;
  update(dt: number): void;
  readonly current: ClipName | null;
}

/** Makes one standing instance from a loaded template. Instances share geometry, textures and materials. */
export function instantiate(template: CharacterTemplate, anims: AnimationSet): CharacterInstance {
  const model = cloneSkinned(template.scene);
  // The models face +z (glTF convention). Callers set the heading on `root`.
  const root = new THREE.Group();
  root.add(model);
  const mixer = new THREE.AnimationMixer(model);
  let hip: THREE.Vector3 | null = null;
  model.traverse((n) => {
    if (n.name === 'mixamorigHips') hip = n.position.clone();
  });

  const clips = new Map<ClipName, THREE.AnimationClip>();
  for (const [name, original] of anims.clips) {
    const c = original.clone();
    if (hip && anims.hipRest) {
      for (const track of c.tracks) {
        if (track.name === 'mixamorigHips.position') {
          const scaled = scaleHipTrack(track.values, anims.hipRest, hip);
          for (let i = 0; i < scaled.length; i += 1) track.values[i] = scaled[i]!;
        }
      }
    }
    clips.set(name, c);
  }

  let current: ClipName | null = null;
  let action: THREE.AnimationAction | null = null;
  return {
    root,
    mixer,
    get current() {
      return current;
    },
    setOutfit(outfit) {
      let triangles = 0;
      model.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.visible = isPartVisible(mesh.name, outfit);
        if (mesh.visible) triangles += template.trianglesByMesh.get(mesh.name) ?? 0;
      });
      return triangles;
    },
    play(name, opts) {
      if (current === name) return;
      const clip = clips.get(name);
      if (!clip) throw new Error(`No animation clip "${name}"`);
      const next = mixer.clipAction(clip);
      next.reset();
      if (opts?.loop === false) {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = false;
      }
      next.timeScale = opts?.timeScale ?? 1;
      next.play();
      if (action) action.crossFadeTo(next, 0.25, false);
      action = next;
      current = name;
    },
    update(dt) {
      mixer.update(dt);
    },
  };
}

export { clipFor };
