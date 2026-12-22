import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A poster on a yellow wall: black letters, a red stamp. The loudest of the light looks. */
export const forbiddenLook: GameLook = {
  id: 'forbidden',
  isDark: false,
  colors: {
    ground: '#FFD43A',
    surface: '#FFF6D2',
    well: '#FFE680',
    raised: '#FFFDF2',
    line: '#D9A91A',
    lineStrong: '#7E5C00',
    ink: '#1A1206',
    inkSoft: '#43330C',
    inkDim: '#554310',
    accent: '#B8141F',
    onAccent: '#FFFFFF',
    accentInk: '#A00F19',
    success: '#0B5A32',
    warning: '#6E4200',
    danger: '#A00F19',
    info: '#124A9E',
    header: '#1A1206',
    onHeader: '#FFE88A',
    onHeaderDim: '#E0C870',
  },
  font: 'Anton_400Regular',
  fontScale: 1.02,
  corners: 'sharp',
  art: 'megaphone',
};
