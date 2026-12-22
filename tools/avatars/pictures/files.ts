// Stand-in for `runtime/files.ts` (Expo assets) when the avatar engine runs in the picture tool's browser page: an asset is its URL.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** A garment is named by its place in assets/avatars (the app reads it from a pack). */
const urlOf = (module: unknown): string => (String(module).startsWith('clothes/') ? `/assets/avatars/${String(module)}` : String(module));

export async function readBytes(module: unknown): Promise<ArrayBuffer> {
  const r = await fetch(urlOf(module));
  if (!r.ok) throw new Error(`HTTP ${r.status} ${String(module)}`);
  return r.arrayBuffer();
}

export async function parseGlb(bytes: ArrayBuffer): Promise<GLTF> {
  return new Promise((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
}

const cache = new Map<string, Promise<THREE.Texture>>();
export function loadTexture(module: unknown, srgb = true): Promise<THREE.Texture> {
  const url = urlOf(module);
  let p = cache.get(url);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(url).then((t) => {
      t.flipY = false;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    });
    cache.set(url, p);
  }
  return p;
}
