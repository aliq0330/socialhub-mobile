import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Okey is a coffeehouse: walnut, brass, ivory tiles and the blue felt of the table. */
export const okeyLook: GameLook = {
  id: 'okey',
  isDark: true,
  colors: {
    ground: '#22140B',
    surface: '#33200F',
    well: '#2A190C',
    raised: '#4A2F18',
    line: '#553719',
    lineStrong: '#7A532B',
    ink: '#F6E7C6',
    inkSoft: '#DCC49A',
    inkDim: '#BFA47A',
    accent: '#E7B766',
    onAccent: '#2A1606',
    accentInk: '#F0CB8A',
    success: '#7FC79B',
    warning: '#F2B84B',
    danger: '#F59288',
    info: '#8FBDEB',
    header: '#143658',
    onHeader: '#F2F5F7',
    onHeaderDim: '#B9CAD6',
  },
  font: 'YesevaOne_400Regular',
  fontScale: 0.94,
  corners: 'soft',
  art: 'felt',
};
