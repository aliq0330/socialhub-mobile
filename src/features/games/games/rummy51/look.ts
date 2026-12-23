import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** The first class saloon of an old steamer: deep sea blue, brass and starched linen. */
export const rummy51Look: GameLook = {
  id: 'rummy51',
  isDark: true,
  colors: {
    ground: '#0B1830',
    surface: '#132646',
    well: '#071022',
    raised: '#1D365F',
    line: '#2E4C7C',
    lineStrong: '#4F75AF',
    ink: '#F6F9FF',
    inkSoft: '#D0DDF2',
    inkDim: '#A0B4D4',
    accent: '#F4B942',
    onAccent: '#2A1A02',
    accentInk: '#FACB69',
    success: '#8BE0B4',
    warning: '#F8D07A',
    danger: '#FF9E93',
    info: '#8FD0FF',
    header: '#17407F',
    onHeader: '#F4F8FF',
    onHeaderDim: '#BCD0F0',
  },
  font: 'FjallaOne_400Regular',
  fontScale: 1.02,
  corners: 'sharp',
  art: 'steamer',
};
