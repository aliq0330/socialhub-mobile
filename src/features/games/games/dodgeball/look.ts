import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A sports poster at night: deep indigo hall, the blue and the red corner, lemon lamps, heavy leaning letters. */
export const dodgeballLook: GameLook = {
  id: 'dodgeball',
  isDark: true,
  colors: {
    ground: '#10123A',
    surface: '#1B1E54',
    well: '#0A0B28',
    raised: '#282C70',
    line: '#373C8C',
    lineStrong: '#7E86E8',
    ink: '#FFFFFF',
    inkSoft: '#DCDFFF',
    inkDim: '#B6BBF0',
    accent: '#FFD21F',
    onAccent: '#1A1440',
    accentInk: '#FFE169',
    success: '#7CF2A8',
    warning: '#FFC24A',
    danger: '#FF9AA8',
    info: '#8FC4FF',
    header: '#B51E45',
    onHeader: '#FFFFFF',
    onHeaderDim: '#FFDCE4',
  },
  font: 'RacingSansOne_400Regular',
  fontScale: 0.96,
  corners: 'round',
  art: 'dodgeball',
};
