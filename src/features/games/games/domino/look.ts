import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** By the fireside: mahogany, ivory tiles, a brass pin. */
export const dominoLook: GameLook = {
  id: 'domino',
  isDark: true,
  colors: {
    ground: '#241013',
    surface: '#38191E',
    well: '#1A0A0D',
    raised: '#4E252C',
    line: '#6B3840',
    lineStrong: '#9A5C66',
    ink: '#FFF6E8',
    inkSoft: '#EFDCCB',
    inkDim: '#CDB2A6',
    accent: '#FFE7B8',
    onAccent: '#2A1410',
    accentInk: '#FFE7B8',
    success: '#A9E0AE',
    warning: '#F8D07C',
    danger: '#FFA6A0',
    info: '#A9D6F0',
    header: '#7A2430',
    onHeader: '#FFF6E8',
    onHeaderDim: '#F2CFC8',
  },
  font: 'Oswald_700Bold',
  fontScale: 1,
  corners: 'soft',
  art: 'dominoes',
};
