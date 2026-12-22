import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Sunday at the kitchen table: warm honey wood, cream board and four sweet-shop colours. */
export const ludoLook: GameLook = {
  id: 'ludo',
  isDark: true,
  colors: {
    ground: '#3A1D12',
    surface: '#4F2A1A',
    well: '#32180E',
    raised: '#653822',
    line: '#7A4A30',
    lineStrong: '#A06A48',
    ink: '#FFF3DF',
    inkSoft: '#F0D2B0',
    inkDim: '#DDB891',
    accent: '#FF7A59',
    onAccent: '#2A0B02',
    accentInk: '#FFA183',
    success: '#9BE38B',
    warning: '#FFD56B',
    danger: '#FFA39A',
    info: '#9ED7FF',
    header: '#7A2E1A',
    onHeader: '#FFF3DF',
    onHeaderDim: '#FFD9BD',
  },
  font: 'Baloo2_800ExtraBold',
  fontScale: 0.95,
  corners: 'round',
  art: 'cross',
};
