import type { CharacterId, TextureManifest } from './characterSpec';

/**
 * Static `require`s of the prepared character files (Metro needs literal paths). Generated from the manifests that
 * `tools/characters/prepare-characters.mjs` writes: regenerate it when characters are added. Textures are keyed by the mesh they belong to.
 */
export interface CharacterFiles {
  glb: number;
  manifest: TextureManifest;
  textures: Readonly<Record<string, number>>;
}

export const CHARACTER_FILES: Readonly<Record<CharacterId, CharacterFiles>> = {
  sophia: {
    glb: require('../../../../../../assets/characters/sophia.glb'),
    manifest: require('../../../../../../assets/characters/sophia/manifest.json') as TextureManifest,
    textures: {
      Body: require('../../../../../../assets/characters/sophia/Body.jpg'),
      Hair: require('../../../../../../assets/characters/sophia/Hair.png'),
      Outfit_original: require('../../../../../../assets/characters/sophia/Outfit_original.jpg'),
      Shoes: require('../../../../../../assets/characters/sophia/Shoes.jpg'),
      Skin_original: require('../../../../../../assets/characters/sophia/Skin_original.jpg'),
      Skin_shirt: require('../../../../../../assets/characters/sophia/Skin_shirt.jpg'),
      Skin_tee: require('../../../../../../assets/characters/sophia/Skin_tee.jpg'),
      Top_shirt: require('../../../../../../assets/characters/sophia/Top_shirt.jpg'),
      Top_tee: require('../../../../../../assets/characters/sophia/Top_tee.jpg'),
      Trousers: require('../../../../../../assets/characters/sophia/Trousers.jpg'),
    },
  },
  daniel: {
    glb: require('../../../../../../assets/characters/daniel.glb'),
    manifest: require('../../../../../../assets/characters/daniel/manifest.json') as TextureManifest,
    textures: {
      Body: require('../../../../../../assets/characters/daniel/Body.jpg'),
      Hair: require('../../../../../../assets/characters/daniel/Hair.png'),
      Outfit_original: require('../../../../../../assets/characters/daniel/Outfit_original.jpg'),
      Shoes: require('../../../../../../assets/characters/daniel/Shoes.jpg'),
      Skin_original: require('../../../../../../assets/characters/daniel/Skin_original.jpg'),
      Skin_shirt: require('../../../../../../assets/characters/daniel/Skin_shirt.jpg'),
      Skin_tee: require('../../../../../../assets/characters/daniel/Skin_tee.jpg'),
      Top_shirt: require('../../../../../../assets/characters/daniel/Top_shirt.jpg'),
      Top_tee: require('../../../../../../assets/characters/daniel/Top_tee.jpg'),
      Trousers: require('../../../../../../assets/characters/daniel/Trousers.jpg'),
    },
  },
};

export const ANIMATION_FILE: number = require('../../../../../../assets/characters/anims.glb');
