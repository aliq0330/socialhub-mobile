import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A village under a full moon: plum night, candle light and one drop of red. */
export const vampireLook: GameLook = {
  id: 'vampire',
  isDark: true,
  colors: {
    ground: '#140D22',
    surface: '#221836',
    well: '#0E0918',
    raised: '#2F234A',
    line: '#46366B',
    lineStrong: '#7260A3',
    ink: '#F5EBDD',
    inkSoft: '#D2C6E2',
    inkDim: '#AFA2C6',
    accent: '#F0555F',
    onAccent: '#2B0206',
    accentInk: '#FF8A8F',
    success: '#8FE0A5',
    warning: '#FFCF7A',
    danger: '#FF9C94',
    info: '#9CC7FF',
    header: '#2A1747',
    onHeader: '#FBEFDC',
    onHeaderDim: '#D9C8E8',
  },
  font: 'GrenzeGotisch_700Bold',
  fontScale: 1.16,
  corners: 'soft',
  art: 'village',
};
