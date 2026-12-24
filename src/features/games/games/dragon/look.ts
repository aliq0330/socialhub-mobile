import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** The night over a volcano: basalt violet, embers and dragon's gold. */
export const dragonLook: GameLook = {
  id: 'dragon',
  isDark: true,
  colors: {
    ground: '#1C0F1E',
    surface: '#2B1829',
    well: '#120914',
    raised: '#3B2234',
    line: '#57334A',
    lineStrong: '#A8687A',
    ink: '#FFF3E2',
    inkSoft: '#F2DCD0',
    inkDim: '#D3B3AE',
    accent: '#FF9A2E',
    onAccent: '#2E0E02',
    accentInk: '#FFB65C',
    success: '#A9EE9C',
    warning: '#FFD95A',
    danger: '#FF9A8C',
    info: '#A9D6FF',
    header: '#5B2580',
    onHeader: '#FFF6E8',
    onHeaderDim: '#F0D6F2',
  },
  font: 'Metamorphous_400Regular',
  fontScale: 0.96,
  corners: 'soft',
  art: 'flames',
};
