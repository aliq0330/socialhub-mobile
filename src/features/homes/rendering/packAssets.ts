import { Platform } from 'react-native';
import * as THREE from 'three';

import { HOMES_PACKS, packedBytes, packedPicture, SHARED_VENUE_PACKS, VENUE_PACKS } from '@/core/packs';

import { parseGlb } from '../../world/public.ts';

import type { HomeAssets } from './assets';

const SHELVES = { homes: HOMES_PACKS, venues: [...SHARED_VENUE_PACKS, ...Object.values(VENUE_PACKS)] } as const;

/** A few files at a time: a phone that opens a hundred at once stutters. */
const LANES = 5;
let running = 0;
const waiting: (() => void)[] = [];
async function inLane<T>(job: () => Promise<T>): Promise<T> {
  if (running >= LANES) await new Promise<void>((go) => waiting.push(go));
  running += 1;
  try {
    return await job();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

/** The files of the homes as the app has them: parts of the packs that came with the update. */
export const packAssets: HomeAssets = {
  model: (set, id) => inLane(async () => parseGlb(await packedBytes(SHELVES[set], `models/${id}.glb`))),
  picture: (set, name, tile, mipmaps) =>
    inLane(async () => {
      const source = await packedPicture(SHELVES[set], name).catch(() => null);
      if (!source) return null;
      let tex: THREE.Texture;
      if (Platform.OS === 'web') {
        tex = await new THREE.TextureLoader().loadAsync(source.uri).finally(source.release);
      } else {
        // React Native decodes no pictures: expo-gl reads the file itself
        tex = new THREE.Texture();
        (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
        (tex as unknown as { image: unknown }).image = { data: { localUri: source.uri }, width: source.width, height: source.height };
      }
      tex.flipY = false;
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = mipmaps;
      tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = mipmaps ? 4 : 1;
      tex.needsUpdate = true;
      return tex;
    }),
};
