import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A tea house by the water: pomegranate walls, brass lamps and turquoise tiles. */
export const backgammonLook: GameLook = {
  id: 'backgammon',
  isDark: true,
  colors: {
    ground: '#2A0F17',
    surface: '#3D1822',
    well: '#210B12',
    raised: '#52222E',
    line: '#6B3140',
    lineStrong: '#96505F',
    ink: '#FFF1E0',
    inkSoft: '#F0D3C4',
    inkDim: '#DDB3A7',
    accent: '#3FD0BE',
    onAccent: '#04211D',
    accentInk: '#62DCCC',
    success: '#A9E08C',
    warning: '#FFD27A',
    danger: '#FFAE9F',
    info: '#9FDDF2',
    header: '#641C2B',
    onHeader: '#FFF1E0',
    onHeaderDim: '#F6CDBB',
  },
  font: 'ElMessiri_700Bold',
  fontScale: 0.95,
  corners: 'soft',
  art: 'points',
};
