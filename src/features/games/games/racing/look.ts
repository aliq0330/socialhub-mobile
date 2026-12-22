import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Racing is asphalt, a chequered band and slanted race numbers in signal red. */
export const racingLook: GameLook = {
  id: 'racing',
  isDark: true,
  colors: {
    ground: '#16181D',
    surface: '#20242B',
    well: '#2A2F38',
    raised: '#363D48',
    line: '#3A414D',
    lineStrong: '#58616F',
    ink: '#F5F7FA',
    inkSoft: '#C2C9D4',
    inkDim: '#A2ABB9',
    accent: '#FF4A26',
    onAccent: '#1A0500',
    accentInk: '#FF9478',
    success: '#4FD18B',
    warning: '#FFC73A',
    danger: '#FF9AA8',
    info: '#62C6FF',
    header: '#C22A0E',
    onHeader: '#FFFFFF',
    onHeaderDim: '#FFE0D8',
  },
  font: 'BarlowCondensed_800ExtraBold_Italic',
  fontScale: 1.14,
  corners: 'sharp',
  art: 'checkers',
};
