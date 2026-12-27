import type { ImageSourcePropType } from 'react-native';

/** One picture of each film, taken from the film itself (CC BY, see engine/films.ts). */
export const POSTERS: Readonly<Record<string, ImageSourcePropType>> = {
  caminandes: require('../../../../assets/cinema/caminandes.webp'),
  bunny: require('../../../../assets/cinema/bunny.webp'),
  sintel: require('../../../../assets/cinema/sintel.webp'),
  llamigos: require('../../../../assets/cinema/llamigos.webp'),
  steel: require('../../../../assets/cinema/steel.webp'),
  elephants: require('../../../../assets/cinema/elephants.webp'),
};
