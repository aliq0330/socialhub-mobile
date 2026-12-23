import { BACKS } from '../cards/styles';

/* eslint-disable @typescript-eslint/no-require-imports */
/** Pictures of the 3D cards, made by `tools/games/cards/build.mjs` from the flat ones: 9 x 6 faces a sheet, 4 backs across. */
export const FACE_SHEETS: Readonly<Record<string, number>> = {
  classic: require('../../../../../assets/games/cards/face_classic.jpg') as number,
  big: require('../../../../../assets/games/cards/face_big.jpg') as number,
  night: require('../../../../../assets/games/cards/face_night.jpg') as number,
  rose: require('../../../../../assets/games/cards/face_rose.jpg') as number,
  mint: require('../../../../../assets/games/cards/face_mint.jpg') as number,
  sepia: require('../../../../../assets/games/cards/face_sepia.jpg') as number,
  velvet: require('../../../../../assets/games/cards/face_velvet.jpg') as number,
};
export const BACK_SHEET = require('../../../../../assets/games/cards/backs.jpg') as number;
export const BACK_NAMES = Object.keys(BACKS);
export const FACE_GRID = [9, 6] as const;
export const BACK_GRID = [4, Math.ceil(BACK_NAMES.length / 4)] as const;
export const JOKER = 52;
