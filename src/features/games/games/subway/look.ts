import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Rüzgâr Kuryeleri: the sky just after sunset, deep indigo with a turquoise wind; the coral of the last light warns. */
export const subwayLook: GameLook = {
  id: 'subway',
  isDark: true,
  colors: {
    ground: '#0E1236',
    surface: '#191E4C',
    well: '#232960',
    raised: '#2F3678',
    line: '#363E82',
    lineStrong: '#5963B4',
    ink: '#FFFFFF',
    inkSoft: '#CFD5F6',
    inkDim: '#AEB6E4',
    accent: '#35E6D0',
    onAccent: '#06231F',
    accentInk: '#4DEFDB',
    success: '#6FE39A',
    warning: '#FFC45C',
    danger: '#FF8F85',
    info: '#7FC4FF',
    header: '#151A48',
    onHeader: '#FFFFFF',
    onHeaderDim: '#C5CCF4',
  },
  font: 'Exo2_900Black_Italic',
  fontScale: 0.92,
  corners: 'round',
  art: 'wind',
};
