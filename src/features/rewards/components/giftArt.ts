import type { ImageSourcePropType } from 'react-native';

import { ART } from '@/core/art';

const GIFTS: Readonly<Record<string, ImageSourcePropType>> = {
  gift_rose: require('../../../../assets/art/gifts/rose.webp') as ImageSourcePropType,
  gift_heart: require('../../../../assets/art/gifts/heart.webp') as ImageSourcePropType,
  gift_trophy: ART.trophy,
  gift_cake: require('../../../../assets/art/gifts/cake.webp') as ImageSourcePropType,
  gift_star: require('../../../../assets/art/gifts/star.webp') as ImageSourcePropType,
  gift_crown: ART.crown,
  gift_rocket: require('../../../../assets/art/gifts/rocket.webp') as ImageSourcePropType,
};

/** The picture of a gift; one this version does not know is a wrapped present. */
export const giftArt = (id: string): ImageSourcePropType => GIFTS[id] ?? ART.gift;
