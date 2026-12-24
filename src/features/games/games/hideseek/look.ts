import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** An old school at night: ink blue corridors, the warm yellow of a torch, mint for who hides, orange for who seeks, round chalky letters. */
export const hideseekLook: GameLook = {
  id: 'hideseek',
  isDark: true,
  colors: {
    ground: '#0B1420',
    surface: '#13202F',
    well: '#070D15',
    raised: '#1D3044',
    line: '#2B435B',
    lineStrong: '#7C9CB8',
    ink: '#FFFFFF',
    inkSoft: '#DDE8F2',
    inkDim: '#A9BED1',
    accent: '#FFD062',
    onAccent: '#2B1D05',
    accentInk: '#FFDB85',
    success: '#7BF2C0',
    warning: '#FFD15C',
    danger: '#FF9C95',
    info: '#9ED8FF',
    header: '#1F5248',
    onHeader: '#FFFFFF',
    onHeaderDim: '#D3F3EA',
  },
  font: 'Coiny_400Regular',
  fontScale: 1.04,
  corners: 'round',
  art: 'disguise',
};
