import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A ship's console at night: blue black steel, ice blue light, warning orange, angular letters. */
export const starshipLook: GameLook = {
  id: 'starship',
  isDark: true,
  colors: {
    ground: '#060D1A',
    surface: '#0E1A2E',
    well: '#040912',
    raised: '#182842',
    line: '#22385A',
    lineStrong: '#4A76B0',
    ink: '#F1F7FF',
    inkSoft: '#CBDCF2',
    inkDim: '#9DB5D3',
    accent: '#6FE3FF',
    onAccent: '#04202C',
    accentInk: '#8FEAFF',
    success: '#6FF0AE',
    warning: '#FFC65A',
    danger: '#FF8585',
    info: '#9CC2FF',
    header: '#0F2A4A',
    onHeader: '#F1F7FF',
    onHeaderDim: '#BBD5F0',
  },
  font: 'ChakraPetch_700Bold',
  fontScale: 1,
  corners: 'sharp',
  art: 'starship',
};
