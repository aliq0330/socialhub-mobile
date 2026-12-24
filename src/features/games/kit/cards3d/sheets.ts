import { BACKS } from '../cards/styles';
import { packed, type FileRef } from '../stage/assets';

/** Pictures of the 3D cards, made by `tools/games/cards/build.mjs` from the flat ones: 9 x 6 faces a sheet, 4 backs across. */
export const FACE_SHEETS: Readonly<Record<string, FileRef>> = {
  classic: packed('cards', 'face_classic.jpg'),
  big: packed('cards', 'face_big.jpg'),
  night: packed('cards', 'face_night.jpg'),
  rose: packed('cards', 'face_rose.jpg'),
  mint: packed('cards', 'face_mint.jpg'),
  sepia: packed('cards', 'face_sepia.jpg'),
  velvet: packed('cards', 'face_velvet.jpg'),
};
export const BACK_SHEET = packed('cards', 'backs.jpg');
export const BACK_NAMES = Object.keys(BACKS);
export const FACE_GRID = [9, 6] as const;
export const BACK_GRID = [4, Math.ceil(BACK_NAMES.length / 4)] as const;
export const JOKER = 52;
