import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** An art class in the morning: lavender paper, violet ink and a box of crayons. */
export const sketchLook: GameLook = {
  id: 'sketch',
  isDark: false,
  colors: {
    ground: '#EFEAFF',
    surface: '#FFFFFF',
    well: '#E2DAFB',
    raised: '#F7F4FF',
    line: '#CFC4F2',
    lineStrong: '#8F80C8',
    ink: '#241A4A',
    inkSoft: '#4B3F78',
    inkDim: '#5F5390',
    accent: '#6A2BD9',
    onAccent: '#FFFFFF',
    accentInk: '#5A1FC4',
    success: '#0B6E46',
    warning: '#8A5200',
    danger: '#B3202F',
    info: '#0B5FA8',
    header: '#6A3FD6',
    onHeader: '#FFFFFF',
    onHeaderDim: '#E9E0FF',
  },
  font: 'CaveatBrush_400Regular',
  fontScale: 1.12,
  corners: 'round',
  art: 'easel',
};
