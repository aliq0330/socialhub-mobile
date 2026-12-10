import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * File access for the creator: bundled assets as bytes, glTF parsing and textures. Same techniques as the world module's
 * character lab (verified in a desktop browser; on a phone this path has not run yet, see docs/AVATAR-CREATOR.md).
 * Pictures are separate files because React Native has no image decoder for pictures inside a GLB.
 */
async function assetUri(module: number): Promise<string> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  return asset.localUri ?? asset.uri;
}

export async function readBytes(module: number): Promise<ArrayBuffer> {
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

const textureCache = new Map<number, Promise<THREE.Texture>>();

/** One texture per bundled picture, shared by every avatar that uses it. */
export function loadTexture(module: number, srgb = true): Promise<THREE.Texture> {
  let p = textureCache.get(module);
  if (!p) {
    p = makeTexture(module, srgb);
    textureCache.set(module, p);
    p.catch(() => textureCache.delete(module));
  }
  return p;
}

async function makeTexture(module: number, srgb: boolean): Promise<THREE.Texture> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
  } else {
    // expo-gl uploads an Expo asset handed to texImage2D natively (the expo-three technique).
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? 512, height: asset.height ?? 512 };
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
  }
  tex.flipY = false; // glTF UV origin is top-left
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
