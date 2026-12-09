import type { SocialHubId } from './socialHubSpec';

/** Static `require`s of the SocialHub original character files (Metro needs literal paths). */
export interface SocialHubFiles {
  glb: number;
  eye: number;
}

export const SOCIALHUB_FILES: Readonly<Record<SocialHubId, SocialHubFiles>> = {
  sh_male: {
    glb: require('../../../../../../assets/characters/socialhub/male.glb'),
    eye: require('../../../../../../assets/characters/socialhub/male_eye.png'),
  },
  sh_female: {
    glb: require('../../../../../../assets/characters/socialhub/female.glb'),
    eye: require('../../../../../../assets/characters/socialhub/female_eye.png'),
  },
};
