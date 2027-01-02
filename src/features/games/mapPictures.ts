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
  hideseek: {
    school: require('../../../assets/games/places/hideseek_school.webp'),
    museum: require('../../../assets/games/places/hideseek_museum.webp'),
    toyshop: require('../../../assets/games/places/hideseek_toyshop.webp'),
  },
  starship: {
    ship: require('../../../assets/games/places/starship_ship.webp'),
    polar: require('../../../assets/games/places/starship_polar.webp'),
    submarine: require('../../../assets/games/places/starship_submarine.webp'),
  },
  dodgeball: {
    gym: require('../../../assets/games/places/dodgeball_gym.webp'),
    beach: require('../../../assets/games/places/dodgeball_beach.webp'),
    roof: require('../../../assets/games/places/dodgeball_roof.webp'),
    ice: require('../../../assets/games/places/dodgeball_ice.webp'),
  },
  giantball: {
    street: require('../../../assets/games/places/giantball_street.webp'),
    winter: require('../../../assets/games/places/giantball_winter.webp'),
    harbor: require('../../../assets/games/places/giantball_harbor.webp'),
    moon: require('../../../assets/games/places/giantball_moon.webp'),
  },
  hockey: {
    arcade: require('../../../assets/games/places/hockey_arcade.webp'),
    lake: require('../../../assets/games/places/hockey_lake.webp'),
    orbit: require('../../../assets/games/places/hockey_orbit.webp'),
    deep: require('../../../assets/games/places/hockey_deep.webp'),
  },
  headball: {
    street: require('../../../assets/games/places/headball_street.webp'),
    roof: require('../../../assets/games/places/headball_roof.webp'),
    winter: require('../../../assets/games/places/headball_winter.webp'),
    stadium: require('../../../assets/games/places/headball_stadium.webp'),
  },
};
