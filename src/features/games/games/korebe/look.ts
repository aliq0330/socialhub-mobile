import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** An old storybook about the palace: İznik turquoise, ivory letters, coral, and the crimson of the blindfold. */
export const korebeLook: GameLook = {
  id: 'korebe',
  isDark: true,
  colors: {
    ground: '#08363D',
    surface: '#0E4A53',
    well: '#052529',
    raised: '#155F69',
    line: '#1F737E',
    lineStrong: '#57B4BC',
    ink: '#FFF6E6',
    inkSoft: '#DCEBE6',
    inkDim: '#B3D4D2',
    accent: '#FF9C88',
    onAccent: '#3A0B10',
    accentInk: '#FFB3A3',
    success: '#A6EFB4',
    warning: '#FFD27A',
    danger: '#FFA9A9',
    info: '#A5E3FF',
    header: '#8E1B33',
    onHeader: '#FFF6E6',
    onHeaderDim: '#FFDCD8',
  },
  font: 'BerkshireSwash_400Regular',
  fontScale: 1.08,
  corners: 'round',
  art: 'blindfold',
};
