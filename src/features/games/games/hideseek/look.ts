import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A summer party in a bright villa: pool blue at night, mint for who hides, sunny orange for who seeks, round bouncing letters. */
export const hideseekLook: GameLook = {
  id: 'hideseek',
  isDark: true,
  colors: {
    ground: '#10264F',
    surface: '#18336A',
    well: '#0A1A3A',
    raised: '#234586',
    line: '#30579F',
    lineStrong: '#7FA8EE',
    ink: '#FFFFFF',
    inkSoft: '#DCE8FF',
    inkDim: '#B4C9F2',
    accent: '#FFC93C',
    onAccent: '#33210A',
    accentInk: '#FFD76A',
    success: '#7BF2C0',
    warning: '#FFD15C',
    danger: '#FFA0A0',
    info: '#9ED8FF',
    header: '#0F7565',
    onHeader: '#FFFFFF',
    onHeaderDim: '#D5FFF3',
  },
  font: 'Coiny_400Regular',
  fontScale: 1.04,
  corners: 'round',
  art: 'disguise',
};
