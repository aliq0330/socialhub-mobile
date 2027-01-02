import type { ImageSourcePropType } from 'react-native';

/**
 * Pictures of the places a game can be played in, by game and by the value of its setting `map` (taken from the scenes themselves by
 * tools/store-pictures/places.mjs). `surprise` has none of its own: PlacePicture lays all of them together.
 */
export const PLACES: Readonly<Record<string, Readonly<Record<string, ImageSourcePropType>>>> = {
  dragon: {
    dragon: require('../../../assets/games/places/dragon_dragon.webp'),
    kraken: require('../../../assets/games/places/dragon_kraken.webp'),
    clock: require('../../../assets/games/places/dragon_clock.webp'),
    temple: require('../../../assets/games/places/dragon_temple.webp'),
  },
  balloons: {
    isles: require('../../../assets/games/places/balloons_isles.webp'),
    candy: require('../../../assets/games/places/balloons_candy.webp'),
    pirate: require('../../../assets/games/places/balloons_pirate.webp'),
    space: require('../../../assets/games/places/balloons_space.webp'),
  },
  headball: {
    street: require('../../../assets/games/places/headball_street.webp'),
    roof: require('../../../assets/games/places/headball_roof.webp'),
    winter: require('../../../assets/games/places/headball_winter.webp'),
    stadium: require('../../../assets/games/places/headball_stadium.webp'),
  },
};
