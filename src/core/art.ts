import type { ImageSourcePropType } from 'react-native';

/** The app's coloured 3D pictures (assets/art, licences in its THIRD_PARTY.md). Line icons stay `Icon`; these stand where something is won or given. */
export const ART = {
  coin: require('../../assets/art/icons/coin.webp') as ImageSourcePropType,
  coins: require('../../assets/art/icons/coins.webp') as ImageSourcePropType,
  trophy: require('../../assets/art/icons/trophy.webp') as ImageSourcePropType,
  quest: require('../../assets/art/icons/quest.webp') as ImageSourcePropType,
  calendar: require('../../assets/art/icons/calendar.webp') as ImageSourcePropType,
  gift: require('../../assets/art/icons/gift.webp') as ImageSourcePropType,
  chest: require('../../assets/art/icons/chest.webp') as ImageSourcePropType,
  crown: require('../../assets/art/icons/crown.webp') as ImageSourcePropType,
  bolt: require('../../assets/art/icons/bolt.webp') as ImageSourcePropType,
  flame: require('../../assets/art/icons/flame.webp') as ImageSourcePropType,
  king: require('../../assets/art/people/a_king.webp') as ImageSourcePropType,
  wizard: require('../../assets/art/people/a_wizard.webp') as ImageSourcePropType,
} as const;

export type ArtName = keyof typeof ART;
