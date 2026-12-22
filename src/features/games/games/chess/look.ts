import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A reading room at night: slate blue walls, marble, and the ivory of the pieces as the only light. */
export const chessLook: GameLook = {
  id: 'chess',
  isDark: true,
  colors: {
    ground: '#17242B',
    surface: '#21333C',
    well: '#111C22',
    raised: '#2C424D',
    line: '#3A5461',
    lineStrong: '#5A7887',
    ink: '#F4EFE3',
    inkSoft: '#CFD8D8',
    inkDim: '#A9B9BD',
    accent: '#E9D8B0',
    onAccent: '#1E2A2F',
    accentInk: '#E9D8B0',
    success: '#9FD8A9',
    warning: '#F2CF7A',
    danger: '#FFA9A0',
    info: '#A5D4F0',
    header: '#2A4653',
    onHeader: '#F6EFDD',
    onHeaderDim: '#CBD9DB',
  },
  font: 'PlayfairDisplay_800ExtraBold',
  fontScale: 0.92,
  corners: 'sharp',
  art: 'knight',
};
