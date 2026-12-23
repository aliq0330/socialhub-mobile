import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A ball at the palace: bordeaux velvet, candle gold and the letters of an old coin. */
export const kingLook: GameLook = {
  id: 'king',
  isDark: true,
  colors: {
    ground: '#1E0A12',
    surface: '#30121D',
    well: '#14060C',
    raised: '#451C2B',
    line: '#613042',
    lineStrong: '#91506A',
    ink: '#FFF3E6',
    inkSoft: '#EBD3C8',
    inkDim: '#C9A7A4',
    accent: '#EFC15C',
    onAccent: '#2B1207',
    accentInk: '#F7D27F',
    success: '#A6DDA8',
    warning: '#F5CE78',
    danger: '#FF9F98',
    info: '#AFCDF0',
    header: '#6A1830',
    onHeader: '#FFF0DA',
    onHeaderDim: '#EFC9BE',
  },
  font: 'AbrilFatface_400Regular',
  fontScale: 1.04,
  corners: 'soft',
  art: 'crown',
};
