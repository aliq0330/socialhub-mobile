import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A back room at midnight: bottle green, smoke, and lipstick red for the word nobody wants to hear. */
export const bluffLook: GameLook = {
  id: 'bluff',
  isDark: true,
  colors: {
    ground: '#0C1A17',
    surface: '#142A25',
    well: '#07110F',
    raised: '#1F3D36',
    line: '#305850',
    lineStrong: '#4E8578',
    ink: '#F4FFF8',
    inkSoft: '#CDE4DA',
    inkDim: '#9DBDB0',
    accent: '#FF5B6B',
    onAccent: '#2C0309',
    accentInk: '#FF8C97',
    success: '#8FE3A6',
    warning: '#FFD27A',
    danger: '#FF9A8E',
    info: '#9AD4F2',
    header: '#134A3C',
    onHeader: '#F2FFF6',
    onHeaderDim: '#B9DFCE',
  },
  font: 'Pacifico_400Regular',
  fontScale: 0.94,
  corners: 'round',
  art: 'mask',
};
