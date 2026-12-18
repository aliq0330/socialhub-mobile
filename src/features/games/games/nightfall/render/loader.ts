import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Bundled files → three.js objects, on phones and in browsers. Same technique as the avatar creator's runtime (Asset → bytes →
 * GLTFLoader.parse; pictures uploaded by expo-gl from the Expo asset on native). Our GLBs carry vertex colours and no pictures, so
 * Hermes never has to decode an image inside a GLB; surface textures are separate JPEGs.
 */
async function assetUri(module: number): Promise<string> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  return asset.localUri ?? asset.uri;
}

const glbCache = new Map<number, Promise<GLTF>>();

export function loadGlb(module: number): Promise<GLTF> {
  let p = glbCache.get(module);
  if (!p) {
    p = (async () => {
      const res = await fetch(await assetUri(module));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = await res.arrayBuffer();
      const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
      if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative';
      return new Promise<GLTF>((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
    })();
    glbCache.set(module, p);
    p.catch(() => glbCache.delete(module));
  }
  return p;
}

const texCache = new Map<number, Promise<THREE.Texture>>();

/** A repeating surface texture (world-space UVs, so RepeatWrapping). */
export function loadTexture(module: number, srgb: boolean): Promise<THREE.Texture> {
  let p = texCache.get(module);
  if (!p) {
    p = (async () => {
      const asset = Asset.fromModule(module);
      await asset.downloadAsync();
      let tex: THREE.Texture;
      if (Platform.OS === 'web') {
        tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = 4;
      } else {
        tex = new THREE.Texture();
        (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
        (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? 512, height: asset.height ?? 512 };
        // expo-gl uploads the asset itself; mipmaps are generated on the GPU (the sizes are powers of two).
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
      }
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    })();
    texCache.set(module, p);
    p.catch(() => texCache.delete(module));
  }
  return p;
}
