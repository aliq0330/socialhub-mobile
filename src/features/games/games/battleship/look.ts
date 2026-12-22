import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A plotting table on the bridge at night: deep sea blue, brass and signal orange. */
export const battleshipLook: GameLook = {
  id: 'battleship',
  isDark: true,
  colors: {
    ground: '#04121F',
    surface: '#0A2033',
    well: '#061828',
    raised: '#123049',
    line: '#1B4263',
    lineStrong: '#2F6288',
    ink: '#EAF6FF',
    inkSoft: '#A9CBE2',
    inkDim: '#86AEC9',
    accent: '#FF9D3C',
    onAccent: '#201000',
    accentInk: '#FFB266',
    success: '#5FE0A8',
    warning: '#FFD166',
    danger: '#FF8A80',
    info: '#6CCBFF',
    header: '#0B3350',
    onHeader: '#F2FAFF',
    onHeaderDim: '#B7D9EE',
  },
  font: 'RussoOne_400Regular',
  fontScale: 0.9,
  corners: 'sharp',
  art: 'fleet',
};
