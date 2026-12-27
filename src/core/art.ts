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
  talk: require('../../assets/art/icons/talk.webp') as ImageSourcePropType,
  people: require('../../assets/art/icons/people.webp') as ImageSourcePropType,
  search: require('../../assets/art/icons/search.webp') as ImageSourcePropType,
  globe: require('../../assets/art/icons/globe.webp') as ImageSourcePropType,
  shield: require('../../assets/art/icons/shield.webp') as ImageSourcePropType,
  bell: require('../../assets/art/icons/bell.webp') as ImageSourcePropType,
  photo: require('../../assets/art/icons/photo.webp') as ImageSourcePropType,
  key: require('../../assets/art/icons/key.webp') as ImageSourcePropType,
  king: require('../../assets/art/people/a_king.webp') as ImageSourcePropType,
  catpaWave: require('../../assets/art/catpa/wave.webp') as ImageSourcePropType,
  catpaWin: require('../../assets/art/catpa/win.webp') as ImageSourcePropType,
  catpaDice: require('../../assets/art/catpa/dice.webp') as ImageSourcePropType,
  wizard: require('../../assets/art/people/a_wizard.webp') as ImageSourcePropType,
} as const;

export type ArtName = keyof typeof ART;
