import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** NIGHTFALL is seen through a night scope: phosphor green on black, stencil lettering, range rings. */
export const nightfallLook: GameLook = {
  id: 'nightfall',
  isDark: true,
  colors: {
    ground: '#070B0A',
    surface: '#0F1614',
    well: '#16201D',
    raised: '#1F2C28',
    line: '#243530',
    lineStrong: '#3E5A51',
    ink: '#E4F2EA',
    inkSoft: '#A9C2B6',
    inkDim: '#859F93',
    accent: '#86F29B',
    onAccent: '#06210F',
    accentInk: '#86F29B',
    success: '#86F29B',
    warning: '#FFB454',
    danger: '#FF7A6B',
    info: '#6FC3FF',
    header: '#0F1614',
    onHeader: '#E4F2EA',
    onHeaderDim: '#A9C2B6',
  },
  font: 'SairaStencilOne_400Regular',
  fontScale: 0.9,
  corners: 'sharp',
  art: 'scope',
};
