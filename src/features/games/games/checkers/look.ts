import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** An old wooden tavern in the evening: walnut, brass inlay and the red of a tulip. */
export const checkersLook: GameLook = {
  id: 'checkers',
  isDark: true,
  colors: {
    ground: '#23130C',
    surface: '#341E14',
    well: '#1A0D08',
    raised: '#48291A',
    line: '#61402C',
    lineStrong: '#8C6446',
    ink: '#FBF0DF',
    inkSoft: '#E5D2BA',
    inkDim: '#C3AA8E',
    accent: '#F0BC5A',
    onAccent: '#2A1608',
    accentInk: '#F5CA78',
    success: '#A9DBA0',
    warning: '#F4CF7C',
    danger: '#FFA596',
    info: '#A6D6EA',
    header: '#5A2C1A',
    onHeader: '#FFF2DC',
    onHeaderDim: '#E8CDAE',
  },
  font: 'Philosopher_700Bold',
  fontScale: 1,
  corners: 'soft',
  art: 'tulip',
};
