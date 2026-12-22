import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A school notebook: cream paper, blue lines, a red margin and the red pen of the teacher. */
export const categoriesLook: GameLook = {
  id: 'categories',
  isDark: false,
  colors: {
    ground: '#F6EFDC',
    surface: '#FFFDF5',
    well: '#ECE3CB',
    raised: '#FFFFFF',
    line: '#D8CBA8',
    lineStrong: '#B9A97F',
    ink: '#1E2A44',
    inkSoft: '#3E4A66',
    inkDim: '#56607A',
    accent: '#C22F3D',
    onAccent: '#FFFFFF',
    accentInk: '#B32433',
    success: '#1F6B3C',
    warning: '#7D4E00',
    danger: '#B3261E',
    info: '#1D5C9A',
    header: '#23406E',
    onHeader: '#FFFDF5',
    onHeaderDim: '#D5E2F5',
  },
  font: 'Kalam_700Bold',
  fontScale: 1,
  corners: 'soft',
  art: 'notebook',
};
