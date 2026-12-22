import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Subway is a station: black enamel signs, white lettering and one yellow line. */
export const subwayLook: GameLook = {
  id: 'subway',
  isDark: true,
  colors: {
    ground: '#141414',
    surface: '#1F1F1F',
    well: '#292929',
    raised: '#333333',
    line: '#3A3A3A',
    lineStrong: '#565656',
    ink: '#FFFFFF',
    inkSoft: '#C9C9C9',
    inkDim: '#A6A6A6',
    accent: '#FFD200',
    onAccent: '#141414',
    accentInk: '#FFD200',
    success: '#5FD08A',
    warning: '#FFA53A',
    danger: '#FF8078',
    info: '#6FB7FF',
    header: '#0B0B0B',
    onHeader: '#FFFFFF',
    onHeaderDim: '#CFCFCF',
  },
  font: 'Overpass_800ExtraBold',
  fontScale: 0.94,
  corners: 'sharp',
  art: 'metro',
};
