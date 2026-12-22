import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A comic book of cards on a summer ferry: ink blue night, hot pink and lemon. */
export const pistiLook: GameLook = {
  id: 'pisti',
  isDark: true,
  colors: {
    ground: '#1B1440',
    surface: '#2A2060',
    well: '#140E33',
    raised: '#3A2D7E',
    line: '#4B3C98',
    lineStrong: '#7565CC',
    ink: '#FFFFFF',
    inkSoft: '#DAD3FA',
    inkDim: '#B9AEEB',
    accent: '#FF5FA8',
    onAccent: '#2B0217',
    accentInk: '#FF93C4',
    success: '#8BF0B5',
    warning: '#FFE24D',
    danger: '#FF9E9E',
    info: '#8FE3FF',
    header: '#4A1F8C',
    onHeader: '#FFFFFF',
    onHeaderDim: '#E3D3FF',
  },
  font: 'Bangers_400Regular',
  fontScale: 1.05,
  corners: 'round',
  art: 'pile',
};
