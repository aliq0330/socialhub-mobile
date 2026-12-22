import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Final night in the hall: dark stands, orange leather, a big scoreboard. */
export const hoopsLook: GameLook = {
  id: 'hoops',
  isDark: true,
  colors: {
    ground: '#17122A',
    surface: '#241C3D',
    well: '#100C1F',
    raised: '#30264F',
    line: '#3E3264',
    lineStrong: '#6A5A9C',
    ink: '#FFF7EE',
    inkSoft: '#DACFE8',
    inkDim: '#B3A6C9',
    accent: '#FF7A2E',
    onAccent: '#241003',
    accentInk: '#FF9A5C',
    success: '#5FE08C',
    warning: '#FFC93A',
    danger: '#FF7B7B',
    info: '#7CC4FF',
    header: '#241C3D',
    onHeader: '#FFF7EE',
    onHeaderDim: '#CDBFE0',
  },
  font: 'BebasNeue_400Regular',
  fontScale: 1.12,
  corners: 'soft',
  art: 'hoop',
};
