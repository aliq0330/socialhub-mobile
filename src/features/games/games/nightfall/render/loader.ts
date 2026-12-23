import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { NIGHTFALL_PACKS, packedBytes, packedPicture } from '@/core/packs';

/**
 * Bundled files → three.js objects, on phones and in browsers. Same technique as the avatar creator's runtime (pack → bytes →
 * GLTFLoader.parse; pictures uploaded by expo-gl from a file in the cache on native). Our GLBs carry vertex colours and no pictures, so
 * Hermes never has to decode an image inside a GLB; surface textures are separate JPEGs.
 */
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

const glbCache = new Map<string, Promise<GLTF>>();

export function loadGlb(file: string): Promise<GLTF> {
  let p = glbCache.get(file);
  if (!p) {
    p = (async () => {
      const bytes = await packedBytes(NIGHTFALL_PACKS, file);
      const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
      if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative';
      return new Promise<GLTF>((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
    })();
    track(p);
    glbCache.set(file, p);
    p.catch(() => glbCache.delete(file));
  }
  return p;
}

const texCache = new Map<string, Promise<THREE.Texture>>();
const picCache = new Map<string, Promise<THREE.Texture>>();

/**
 * A picture whose rows count from the top (model UVs of a GLB, atlas cells, the baked light). `repeat` also makes mipmaps; without it
 * the picture is clamped and never mixed with its neighbours in smaller sizes.
 */
export function loadPicture(file: string, repeat: boolean, srgb = false): Promise<THREE.Texture> {
  let p = picCache.get(file);
  if (!p) {
    p = loadTexture(file, srgb).then((t) => {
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
    picCache.set(file, p);
    p.catch(() => picCache.delete(file));
  }
  return p;
}

/** A repeating surface texture (world-space UVs, so RepeatWrapping). */
export function loadTexture(file: string, srgb: boolean): Promise<THREE.Texture> {
  let p = texCache.get(file);
  if (!p) {
    p = (async () => {
      const source = await packedPicture(NIGHTFALL_PACKS, file);
      let tex: THREE.Texture;
      if (Platform.OS === 'web') {
        tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = 4;
      } else {
        tex = new THREE.Texture();
        (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
        (tex as unknown as { image: unknown }).image = { data: { localUri: source.uri }, width: source.width, height: source.height };
        // expo-gl uploads the file itself; mipmaps are generated on the GPU (the sizes are powers of two).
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
    texCache.set(file, p);
    p.catch(() => texCache.delete(file));
  }
  return p;
}
