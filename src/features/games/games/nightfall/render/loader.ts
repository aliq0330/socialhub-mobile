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

/** Files still on their way: the match opens its curtain when this is 0. */
let pending = 0;
export function filesPending(): number {
  return pending;
}
function track<T>(p: Promise<T>): Promise<T> {
  pending++;
  const done = () => {
    pending--;
  };
  p.then(done, done);
  return p;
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
    track(p);
    glbCache.set(module, p);
    p.catch(() => glbCache.delete(module));
  }
  return p;
}

const texCache = new Map<number, Promise<THREE.Texture>>();
const picCache = new Map<number, Promise<THREE.Texture>>();

/**
 * A picture whose rows count from the top (model UVs of a GLB, atlas cells, the baked light). `repeat` also makes mipmaps; without it
 * the picture is clamped and never mixed with its neighbours in smaller sizes.
 */
export function loadPicture(module: number, repeat: boolean, srgb = false): Promise<THREE.Texture> {
  let p = picCache.get(module);
  if (!p) {
    p = loadTexture(module, srgb).then((t) => {
      t.flipY = false;
      if (!repeat) {
        t.wrapS = THREE.ClampToEdgeWrapping;
        t.wrapT = THREE.ClampToEdgeWrapping;
        t.generateMipmaps = false;
        t.minFilter = THREE.LinearFilter;
      }
      t.needsUpdate = true;
      return t;
    });
    picCache.set(module, p);
    p.catch(() => picCache.delete(module));
  }
  return p;
}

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
    track(p);
    texCache.set(module, p);
    p.catch(() => texCache.delete(module));
  }
  return p;
}
