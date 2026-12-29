import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { isOnline, onlineBytes, onlinePicture } from '@/core/online';
import { CLOTHES_PACKS, packedBytes, packedPicture } from '@/core/packs';

/**
 * File access for the creator: bundled assets as bytes, glTF parsing and textures. Same techniques as the world module's
 * character lab (verified in a desktop browser; on a phone this path has not run yet, see docs/AVATAR-CREATOR.md).
 * Pictures are separate files because React Native has no image decoder for pictures inside a GLB.
 */
/** A bundled file: what `require` gives, or a garment's file by its name ('clothes/x.glb'): in the app's pack or on the file server. */
export type FileRef = number | string;

/** On the web `require` gives an address, so the kind of value alone does not tell a packed file from another one. */
const isGarment = (ref: FileRef): ref is string => typeof ref === 'string' && ref.startsWith('clothes/');

async function assetUri(module: FileRef): Promise<string> {
  const asset = Asset.fromModule(module as number);
  await asset.downloadAsync();
  return asset.localUri ?? asset.uri;
}

export async function readBytes(module: FileRef): Promise<ArrayBuffer> {
  if (isGarment(module)) return isOnline(module) ? onlineBytes(module) : packedBytes(CLOTHES_PACKS, module);
  const res = await fetch(await assetUri(module));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}

function ensureUserAgent(): void {
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative';
}

export async function parseGlb(bytes: ArrayBuffer): Promise<GLTF> {
  ensureUserAgent();
  return new Promise((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

const textureCache = new Map<FileRef, Promise<THREE.Texture>>();

/** One texture per bundled picture, shared by every avatar that uses it. */
export function loadTexture(module: FileRef, srgb = true): Promise<THREE.Texture> {
  let p = textureCache.get(module);
  if (!p) {
    p = makeTexture(module, srgb);
    textureCache.set(module, p);
    p.catch(() => textureCache.delete(module));
  }
  return p;
}

/** An address the browser can load, or something expo-gl can read a file from. */
async function pictureOf(module: FileRef) {
  if (isGarment(module)) {
    const p = await (isOnline(module) ? onlinePicture(module) : packedPicture(CLOTHES_PACKS, module));
    return { ...p, data: { localUri: p.uri } };
  }
  const asset = Asset.fromModule(module as number);
  await asset.downloadAsync();
  return { uri: asset.localUri ?? asset.uri, width: asset.width ?? 512, height: asset.height ?? 512, data: asset, release: () => undefined };
}

async function makeTexture(module: FileRef, srgb: boolean): Promise<THREE.Texture> {
  const source = await pictureOf(module);
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
  } else {
    // expo-gl uploads an Expo asset handed to texImage2D natively (the expo-three technique).
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: source.data, width: source.width, height: source.height };
    // smaller copies for far away: without them cloth and skin glitter when the avatar moves (the venues do the same)
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  tex.anisotropy = 4;
  tex.flipY = false; // glTF UV origin is top-left
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
