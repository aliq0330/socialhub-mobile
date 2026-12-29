import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A summer sky to float in: deep sky blue, white clouds, the yellow of the sun, round fat letters. */
export const balloonsLook: GameLook = {
  id: 'balloons',
  isDark: true,
  colors: {
    ground: '#0A3E7E',
    surface: '#0F4A92',
    well: '#083263',
    raised: '#1A5CAE',
    line: '#3376C8',
    lineStrong: '#8CC4FF',
    ink: '#FFFFFF',
    inkSoft: '#DCEBFF',
    inkDim: '#B9D6FA',
    accent: '#FFD02E',
    onAccent: '#3A2600',
    accentInk: '#FFDD63',
    success: '#8BF5B4',
    warning: '#FFD27A',
    danger: '#FFB5AC',
    info: '#BFE0FF',
    header: '#1566CC',
    onHeader: '#FFFFFF',
    onHeaderDim: '#DCEBFF',
  },
  font: 'CherryBombOne_400Regular',
  fontScale: 1.04,
  corners: 'round',
  art: 'balloons',
};
