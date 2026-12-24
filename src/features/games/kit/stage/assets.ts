import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { GAME_PACKS, packedBytes, packedPicture } from '@/core/packs';

/** A bundled file: what Metro gives for it, or its name in the pack of a game (tools/packs.mjs). */
export type FileRef = number | { game: keyof typeof GAME_PACKS; file: string };
export const packed = (game: keyof typeof GAME_PACKS, file: string): FileRef => ({ game, file });

/**
 * Bundled pictures and models of the 3D games (`assets/games/`, built by `tools/games/`). React Native has no decoder for pictures inside a
 * GLB, so models are geometry only and their pictures are separate JPEGs; on phones expo-gl uploads a picture from the Expo asset itself.
 */
export async function loadPicture(ref: FileRef, opts: { color?: boolean; repeat?: number; flipY?: boolean } = {}): Promise<THREE.Texture> {
  let tex: THREE.Texture;
  if (typeof ref === 'object' && 'game' in ref) {
    const source = await packedPicture(GAME_PACKS[ref.game], `${ref.game}/${ref.file}`);
    if (Platform.OS === 'web') tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
    else tex = fromFile({ localUri: source.uri }, source.width, source.height);
  } else {
    const asset = Asset.fromModule(ref);
    await asset.downloadAsync();
    if (Platform.OS === 'web') tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
    else tex = fromFile(asset, asset.width ?? 1024, asset.height ?? 1024);
  }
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

/** expo-gl decodes the picture itself from its file. */
function fromFile(data: { localUri: string | null }, width: number, height: number): THREE.Texture {
  const tex = new THREE.Texture();
  (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
  (tex as unknown as { image: unknown }).image = { data, width, height };
  return tex;
}

export const loadModel = async (module: FileRef): Promise<THREE.Object3D> => (await loadFile(module)).scene;
/** The movements of a file that holds nothing else. */
export const loadClips = async (module: FileRef): Promise<THREE.AnimationClip[]> => (await loadFile(module)).animations;

async function loadFile(module: FileRef): Promise<{ scene: THREE.Object3D; animations: THREE.AnimationClip[] }> {
  if (typeof module === 'object' && 'game' in module) return parseModel(await packedBytes(GAME_PACKS[module.game], `${module.game}/${module.file}`));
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
