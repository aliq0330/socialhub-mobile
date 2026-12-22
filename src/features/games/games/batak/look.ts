import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A card club after midnight: bottle green velvet, gold letters over the bar. */
export const batakLook: GameLook = {
  id: 'batak',
  isDark: true,
  colors: {
    ground: '#0A1F1D',
    surface: '#12302D',
    well: '#071716',
    raised: '#1A403C',
    line: '#285751',
    lineStrong: '#447C74',
    ink: '#F6F1DF',
    inkSoft: '#CBDDD4',
    inkDim: '#A2BFB5',
    accent: '#E3B341',
    onAccent: '#211600',
    accentInk: '#EFC765',
    success: '#8FDDA0',
    warning: '#F5C95C',
    danger: '#FFA59B',
    info: '#9ED9E8',
    header: '#0F3F3A',
    onHeader: '#F9EFD0',
    onHeaderDim: '#C5DCCF',
  },
  font: 'Limelight_400Regular',
  fontScale: 0.88,
  corners: 'sharp',
  art: 'spade',
};
