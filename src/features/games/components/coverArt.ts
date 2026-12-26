import type { ImageSourcePropType } from 'react-native';

/** The picture on a game's card and the size its name is written in (the typefaces differ a lot in width). */
interface CoverArt {
  picture: ImageSourcePropType;
  size: number;
}

/** One line per game; a new game without a line gets the plain card with its glyph (assets/art/covers, made by docs/design/renkli-mockup). */
export const COVER_ART: Readonly<Record<string, CoverArt>> = {
  okey: { picture: require('../../../../assets/art/covers/okey.webp') as ImageSourcePropType, size: 22 },
  trivia: { picture: require('../../../../assets/art/covers/trivia.webp') as ImageSourcePropType, size: 20 },
  word_chain: { picture: require('../../../../assets/art/covers/word_chain.webp') as ImageSourcePropType, size: 22 },
  memory: { picture: require('../../../../assets/art/covers/memory.webp') as ImageSourcePropType, size: 22 },
  battleship: { picture: require('../../../../assets/art/covers/battleship.webp') as ImageSourcePropType, size: 18 },
  ludo: { picture: require('../../../../assets/art/covers/ludo.webp') as ImageSourcePropType, size: 20 },
  categories: { picture: require('../../../../assets/art/covers/categories.webp') as ImageSourcePropType, size: 20 },
  chess: { picture: require('../../../../assets/art/covers/chess.webp') as ImageSourcePropType, size: 21 },
  backgammon: { picture: require('../../../../assets/art/covers/backgammon.webp') as ImageSourcePropType, size: 24 },
  pisti: { picture: require('../../../../assets/art/covers/pisti.webp') as ImageSourcePropType, size: 26 },
  batak: { picture: require('../../../../assets/art/covers/batak.webp') as ImageSourcePropType, size: 22 },
  vampire: { picture: require('../../../../assets/art/covers/vampire.webp') as ImageSourcePropType, size: 24 },
  sketch: { picture: require('../../../../assets/art/covers/sketch.webp') as ImageSourcePropType, size: 21 },
  pool: { picture: require('../../../../assets/art/covers/pool.webp') as ImageSourcePropType, size: 21 },
  golf: { picture: require('../../../../assets/art/covers/golf.webp') as ImageSourcePropType, size: 19 },
  hoops: { picture: require('../../../../assets/art/covers/hoops.webp') as ImageSourcePropType, size: 24 },
  hockey: { picture: require('../../../../assets/art/covers/hockey.webp') as ImageSourcePropType, size: 16 },
  headball: { picture: require('../../../../assets/art/covers/headball.webp') as ImageSourcePropType, size: 24 },
  racing: { picture: require('../../../../assets/art/covers/racing.webp') as ImageSourcePropType, size: 25 },
  subway: { picture: require('../../../../assets/art/covers/subway.webp') as ImageSourcePropType, size: 17 },
  nightfall: { picture: require('../../../../assets/art/covers/nightfall.webp') as ImageSourcePropType, size: 18 },
  enkaz: { picture: require('../../../../assets/art/covers/enkaz.webp') as ImageSourcePropType, size: 30 },
  korebe: { picture: require('../../../../assets/art/covers/korebe.webp') as ImageSourcePropType, size: 24 },
  bowling: { picture: require('../../../../assets/art/covers/bowling.webp') as ImageSourcePropType, size: 22 },
  colorstorm: { picture: require('../../../../assets/art/covers/colorstorm.webp') as ImageSourcePropType, size: 16 },
  copsrobbers: { picture: require('../../../../assets/art/covers/copsrobbers.webp') as ImageSourcePropType, size: 24 },
  giantball: { picture: require('../../../../assets/art/covers/giantball.webp') as ImageSourcePropType, size: 27 },
  dragon: { picture: require('../../../../assets/art/covers/dragon.webp') as ImageSourcePropType, size: 24 },
  starship: { picture: require('../../../../assets/art/covers/starship.webp') as ImageSourcePropType, size: 24 },
  dodgeball: { picture: require('../../../../assets/art/covers/dodgeball.webp') as ImageSourcePropType, size: 21 },
  hideseek: { picture: require('../../../../assets/art/covers/hideseek.webp') as ImageSourcePropType, size: 22 },
  estate: { picture: require('../../../../assets/art/covers/estate.webp') as ImageSourcePropType, size: 20 },
  king: { picture: require('../../../../assets/art/covers/king.webp') as ImageSourcePropType, size: 20 },
  rummy51: { picture: require('../../../../assets/art/covers/rummy51.webp') as ImageSourcePropType, size: 20 },
  bluff: { picture: require('../../../../assets/art/covers/bluff.webp') as ImageSourcePropType, size: 20 },
  checkers: { picture: require('../../../../assets/art/covers/checkers.webp') as ImageSourcePropType, size: 20 },
  fourup: { picture: require('../../../../assets/art/covers/fourup.webp') as ImageSourcePropType, size: 20 },
  mangala: { picture: require('../../../../assets/art/covers/mangala.webp') as ImageSourcePropType, size: 20 },
  domino: { picture: require('../../../../assets/art/covers/domino.webp') as ImageSourcePropType, size: 20 },
  forbidden: { picture: require('../../../../assets/art/covers/forbidden.webp') as ImageSourcePropType, size: 23 },
};
