import { Platform } from 'react-native';
import * as THREE from 'three';

import { bundledFile } from '@/core/packs';

import type { SceneAssets } from './scene.ts';

/** The pictures of the 3D table: the tile atlas, the ornament and the room of `assets/okey/` (tools/okey/build_okey3d_assets.py), and the wood and the cloth every game shares (`assets/games/textures/`). The table, the racks and the tiles are made in code. */
const ATLAS_PNG = require('../../../../../../assets/okey/tiles_atlas.png') as number;
const ORNAMENT_PNG = require('../../../../../../assets/okey/ornament.png') as number;
const ROOM_JPG = require('../../../../../../assets/okey/room.jpg') as number;
const OAK_JPG = require('../../../../../../assets/games/textures/oak.jpg') as number;
const FELT_JPG = require('../../../../../../assets/games/textures/felt.jpg') as number;

async function texture(module: number, mipmaps: boolean): Promise<THREE.Texture> {
  const asset = await bundledFile(module);
  let tex: THREE.Texture;
  if (Platform.OS === 'web') {
    tex = await new THREE.TextureLoader().loadAsync(asset.localUri);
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

/** Loads everything; the ornament and the room may fail (the table is drawn without them), the rest may not. */
export async function loadTableAssets(): Promise<SceneAssets> {
  const [atlas, wood, felt, ornament, room] = await Promise.all([
    texture(ATLAS_PNG, true),
    texture(OAK_JPG, true),
    texture(FELT_JPG, true),
    texture(ORNAMENT_PNG, true).catch(() => null),
    texture(ROOM_JPG, false).catch(() => null),
  ]);
  return { atlas, wood, felt, ornament, room };
}
