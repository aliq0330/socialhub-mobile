import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A summer evening over the Aegean: night-blue water, white houses, gold on every roof. */
export const estateLook: GameLook = {
  id: 'estate',
  isDark: true,
  colors: {
    ground: '#1D2B45',
    surface: '#2A3C5E',
    well: '#17233A',
    raised: '#36507A',
    line: '#40598A',
    lineStrong: '#6682B8',
    ink: '#FFF8E8',
    inkSoft: '#D6E0F5',
    inkDim: '#B4C4E4',
    accent: '#FFC23D',
    onAccent: '#2B1A00',
    accentInk: '#FFD067',
    success: '#7FE0A2',
    warning: '#FFD067',
    danger: '#FF9C94',
    info: '#7FD8EE',
    header: '#0F6E8C',
    onHeader: '#FFFFFF',
    onHeaderDim: '#D3F3FB',
  },
  font: 'DynaPuff_700Bold',
  fontScale: 0.92,
  corners: 'round',
  art: 'skyline',
};
