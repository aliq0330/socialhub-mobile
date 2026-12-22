import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Memory is a wall of glazed İznik tiles: cobalt, turquoise and coral on white. The only look with a light ground. */
export const memoryLook: GameLook = {
  id: 'memory',
  isDark: false,
  colors: {
    ground: '#E6EEF0',
    surface: '#FFFFFF',
    well: '#D6E3E8',
    raised: '#FFFFFF',
    line: '#C3D5DC',
    lineStrong: '#9FBAC6',
    ink: '#12284C',
    inkSoft: '#3B5273',
    inkDim: '#4C6280',
    accent: '#1D4E9E',
    onAccent: '#FFFFFF',
    accentInk: '#1D4E9E',
    success: '#1A6B48',
    warning: '#7A5000',
    danger: '#B3341F',
    info: '#10656C',
    header: '#1D4E9E',
    onHeader: '#FFFFFF',
    onHeaderDim: '#D3E2F5',
  },
  font: 'ReemKufi_700Bold',
  fontScale: 1,
  corners: 'soft',
  art: 'tiles',
};
