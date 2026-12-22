import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** An arcade at midnight: ink blue, cyan tubes, a hot pink puck. */
export const hockeyLook: GameLook = {
  id: 'hockey',
  isDark: true,
  colors: {
    ground: '#050B1F',
    surface: '#0C1736',
    well: '#030817',
    raised: '#15244C',
    line: '#20356B',
    lineStrong: '#3F63B5',
    ink: '#F1FAFF',
    inkSoft: '#C2D6F2',
    inkDim: '#93ABD3',
    accent: '#1FE4FF',
    onAccent: '#00222B',
    accentInk: '#4DEBFF',
    success: '#4DF0A0',
    warning: '#FFD84A',
    danger: '#FF7896',
    info: '#8DB4FF',
    header: '#0C1736',
    onHeader: '#F1FAFF',
    onHeaderDim: '#B4CAEC',
  },
  font: 'Audiowide_400Regular',
  fontScale: 0.88,
  corners: 'sharp',
  art: 'rink',
};
