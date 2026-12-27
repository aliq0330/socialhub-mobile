/** The profile frame a person wears round their picture. The rewards module registers how to read it. */
import type { ImageSourcePropType } from 'react-native';

import { createPersonCache } from '../personCache';

/** The picture of each frame, by item id (assets/art/frames; the hole is `FRAME_HOLE` of its width). A frame this version does not know is not drawn. */
export const FRAME_ART: Readonly<Record<string, ImageSourcePropType>> = {
  global_frame_neon: require('../../../assets/art/frames/neon.webp') as ImageSourcePropType,
  // The mascot's frame. The id is from the time of Limo, the first mascot; people own it, so it stays.
  global_frame_limo: require('../../../assets/art/frames/catpa.webp') as ImageSourcePropType,
  global_frame_flower: require('../../../assets/art/frames/flower.webp') as ImageSourcePropType,
  global_frame_ice: require('../../../assets/art/frames/ice.webp') as ImageSourcePropType,
  global_frame_flame: require('../../../assets/art/frames/flame.webp') as ImageSourcePropType,
  global_frame_gold: require('../../../assets/art/frames/gold.webp') as ImageSourcePropType,
  global_frame_champion: require('../../../assets/art/frames/champion.webp') as ImageSourcePropType,
};
export const FRAME_HOLE = 0.645;

const cache = createPersonCache<string>();

export const registerFrameLoader = cache.register;
export const rememberFrame = cache.remember;
export const useFrameOf = cache.useOf;
