import type { AraId } from './araSpec';

/** Static `require`s of the prepared Ara character files (Metro needs literal paths). Textures are keyed by material name. */
export interface AraFiles {
  glb: number;
  manifest: unknown;
  textures: Readonly<Record<string, number>>;
}

export const ARA_FILES: Readonly<Record<AraId, AraFiles>> = {
  ara_male: {
    glb: require('../../../../../../assets/characters/ara/male.glb'),
    manifest: require('../../../../../../assets/characters/ara/male/manifest.json'),
    textures: {
      'Skin': require('../../../../../../assets/characters/ara/male/skin.jpg'),
      'Skin details': require('../../../../../../assets/characters/ara/male/skin_details.png'),
      'Eyes': require('../../../../../../assets/characters/ara/male/eyes.png'),
      'Eyebrows': require('../../../../../../assets/characters/ara/male/eyebrows.png'),
      'Eyelashes': require('../../../../../../assets/characters/ara/male/eyelashes.png'),
      'Teeth': require('../../../../../../assets/characters/ara/male/teeth.png'),
      'Tongue': require('../../../../../../assets/characters/ara/male/tongue.jpg'),
      'Shoes': require('../../../../../../assets/characters/ara/male/shoes.jpg'),
      'Outfit': require('../../../../../../assets/characters/ara/male/outfit.jpg'),
      'Hair': require('../../../../../../assets/characters/ara/male/hair.png'),
    },
  },
  ara_female: {
    glb: require('../../../../../../assets/characters/ara/female.glb'),
    manifest: require('../../../../../../assets/characters/ara/female/manifest.json'),
    textures: {
      'Skin': require('../../../../../../assets/characters/ara/female/skin.jpg'),
      'Skin details': require('../../../../../../assets/characters/ara/female/skin_details.png'),
      'Eyes': require('../../../../../../assets/characters/ara/female/eyes.png'),
      'Eyebrows': require('../../../../../../assets/characters/ara/female/eyebrows.png'),
      'Eyelashes': require('../../../../../../assets/characters/ara/female/eyelashes.png'),
      'Teeth': require('../../../../../../assets/characters/ara/female/teeth.png'),
      'Tongue': require('../../../../../../assets/characters/ara/female/tongue.jpg'),
      'Shoes': require('../../../../../../assets/characters/ara/female/shoes.jpg'),
      'Outfit': require('../../../../../../assets/characters/ara/female/outfit.jpg'),
      'Hair': require('../../../../../../assets/characters/ara/female/hair.png'),
    },
  },
};
