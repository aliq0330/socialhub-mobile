import { Asset } from 'expo-asset';
import { Platform } from 'react-native';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import type { SceneAssets } from './scene.ts';

/**
 * The bundled files of the 3D table (assets/okey/, built by tools/okey/build_okey3d_assets.py): the Meshy table as geometry plus a
 * separate JPEG (React Native has no decoder for pictures inside a GLB), the tile atlas and the rack wood. Same technique as the
 * avatar creator: Asset -> bytes -> GLTFLoader.parse; on phones expo-gl uploads a picture from the Expo asset itself.
 */
const TABLE_GLB = require('../../../../assets/okey/table.glb') as number;
const TABLE_JPG = require('../../../../assets/okey/table.jpg') as number;
const ATLAS_PNG = require('../../../../assets/okey/tiles_atlas.png') as number;
const WOOD_PNG = require('../../../../assets/okey/rack_wood.png') as number;

async function texture(module: number, mipmaps: boolean): Promise<THREE.Texture> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(asset.localUri ?? asset.uri);
  } else {
    tex = new THREE.Texture();
    (tex as unknown as { isDataTexture: boolean }).isDataTexture = true;
    (tex as unknown as { image: unknown }).image = { data: asset, width: asset.width ?? 1024, height: asset.height ?? 1024 };
  }
  tex.flipY = false; // UVs and atlas cells count from the picture's top-left
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = mipmaps;
  tex.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

async function table(): Promise<THREE.Object3D> {
  const asset = Asset.fromModule(TABLE_GLB);
  await asset.downloadAsync();
  const res = await fetch(asset.localUri ?? asset.uri);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = await res.arrayBuffer();
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator;
  if (nav && typeof nav.userAgent !== 'string') nav.userAgent = 'ReactNative'; // i18n-ignore: user-agent string GLTFLoader reads, never shown
  const gltf = await new Promise<{ scene: THREE.Object3D }>((resolve, reject) => new GLTFLoader().parse(bytes, '', resolve, reject));
  return gltf.scene;
}

/** Loads everything; the table and its picture may fail (a plain table is drawn then), the atlas and the wood may not. */
export async function loadTableAssets(): Promise<SceneAssets> {
  const [atlas, wood, model, map] = await Promise.all([
    texture(ATLAS_PNG, true),
    texture(WOOD_PNG, true),
    table().catch(() => null),
    texture(TABLE_JPG, true).catch(() => null),
  ]);
  return { atlas, wood, table: model, tableMap: map };
}
