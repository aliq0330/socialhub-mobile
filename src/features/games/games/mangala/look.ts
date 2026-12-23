import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A garden table in the afternoon: olive leaves, warm wood and coloured glass. */
export const mangalaLook: GameLook = {
  id: 'mangala',
  isDark: true,
  colors: {
    ground: '#14241A',
    surface: '#203A2A',
    well: '#0D1A12',
    raised: '#2D4F3A',
    line: '#43694F',
    lineStrong: '#6C9A7A',
    ink: '#F6F8EC',
    inkSoft: '#DCE6CF',
    inkDim: '#B2C4A8',
    accent: '#F2B84B',
    onAccent: '#2A1A04',
    accentInk: '#F7CB74',
    success: '#A6E6A8',
    warning: '#F5D37F',
    danger: '#FFA998',
    info: '#9FE0E6',
    header: '#2F6B48',
    onHeader: '#FBFFF4',
    onHeaderDim: '#D6EBD4',
  },
  font: 'Marmelad_400Regular',
  fontScale: 1,
  corners: 'round',
  art: 'hollows',
};
