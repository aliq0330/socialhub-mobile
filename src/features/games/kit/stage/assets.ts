import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { GAME_PACKS, packedBytes, packedPicture } from '@/core/packs';

/** A file of its own (`require`), or one that travels in the pack of its game (tools/packs.mjs, `GAMES`). */
export type GameFile = number | { readonly game: keyof typeof GAME_PACKS; readonly name: string };
const inPack = (f: GameFile): f is Exclude<GameFile, number> => typeof f === 'object' && 'game' in f; // on the web a bundled file may be an object or an address too
export const packed = (game: keyof typeof GAME_PACKS, name: string): GameFile => ({ game, name });

/**
 * Bundled pictures and models of the 3D games (`assets/games/`, built by `tools/games/`). React Native has no decoder for pictures inside a
 * GLB, so models are geometry only and their pictures are separate JPEGs; on phones expo-gl uploads a picture from the Expo asset itself.
 */
export async function loadPicture(module: GameFile, opts: { color?: boolean; repeat?: number; flipY?: boolean } = {}): Promise<THREE.Texture> {
  let tex: THREE.Texture;
  if (inPack(module)) {
    const source = await packedPicture([GAME_PACKS[module.game]], module.name);
    if (Platform.OS === 'web') tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
    else {
      tex = new THREE.Texture();
      (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
      (tex as unknown as { image: unknown }).image = { data: { localUri: source.uri }, width: source.width, height: source.height };
    }
    return dress(tex, opts);
  }
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  if (Platform.OS === 'web') tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
  else {
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? 1024, height: asset.height ?? 1024 };
  }
  return dress(tex, opts);
}

function dress(tex: THREE.Texture, opts: { color?: boolean; repeat?: number; flipY?: boolean }): THREE.Texture {
  tex.flipY = opts.flipY ?? false;
  tex.colorSpace = opts.color === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat, opts.repeat);
  }
  tex.needsUpdate = true;
  return tex;
}

export const loadModel = async (module: GameFile): Promise<THREE.Object3D> => (await loadFile(module)).scene;
/** The movements of a file that holds nothing else. */
export const loadClips = async (module: GameFile): Promise<THREE.AnimationClip[]> => (await loadFile(module)).animations;

async function loadFile(module: GameFile): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  if (inPack(module)) return parseModel(await packedBytes([GAME_PACKS[module.game]], module.name));
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  const res = await fetch(asset.localUri ?? asset.uri);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseModel(await res.arrayBuffer());
}

/** A model whose bytes are here already (out of a pack, `src/core/packs`). */
export function parseModel(bytes: ArrayBuffer): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative'; // i18n-ignore: user-agent string GLTFLoader reads, never shown
  return new Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }>((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

/** The geometry of a named mesh, in the model's own coordinates. */
export function meshGeometry(model: THREE.Object3D, name: string): THREE.BufferGeometry {
  let found: THREE.BufferGeometry | null = null;
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.name === name) found = m.geometry.clone().applyMatrix4(m.matrixWorld);
  });
  if (!found) throw new Error(`no mesh ${name}`);
  return found;
}
