import type { ImageSourcePropType } from 'react-native';

import type { CourseId, RiderId } from './engine/rules';

/** Photographs from the game itself (`tools/subway/pictures/`). */
export const COURSE_PICTURE: Readonly<Record<CourseId, ImageSourcePropType>> = {
  reef: require('../../../../../assets/art/subway/course_reef.webp') as ImageSourcePropType,
  canyon: require('../../../../../assets/art/subway/course_canyon.webp') as ImageSourcePropType,
  bosphorus: require('../../../../../assets/art/subway/course_bosphorus.webp') as ImageSourcePropType,
  glacier: require('../../../../../assets/art/subway/course_glacier.webp') as ImageSourcePropType,
  volcano: require('../../../../../assets/art/subway/course_volcano.webp') as ImageSourcePropType,
};
export const RIDER_PICTURE: Readonly<Record<RiderId, ImageSourcePropType>> = {
  meltem: require('../../../../../assets/art/subway/rider_meltem.webp') as ImageSourcePropType,
  poyraz: require('../../../../../assets/art/subway/rider_poyraz.webp') as ImageSourcePropType,
  lodos: require('../../../../../assets/art/subway/rider_lodos.webp') as ImageSourcePropType,
  karayel: require('../../../../../assets/art/subway/rider_karayel.webp') as ImageSourcePropType,
  imbat: require('../../../../../assets/art/subway/rider_imbat.webp') as ImageSourcePropType,
};
