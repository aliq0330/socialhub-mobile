import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Cosmic night at the bowling hall: violet dark, a neon script, glowing lanes. */
export const bowlingLook: GameLook = {
  id: 'bowling',
  isDark: true,
  colors: {
    ground: '#0D0626',
    surface: '#1B1040',
    well: '#080317',
    raised: '#281858',
    line: '#3A2478',
    lineStrong: '#6B4CC2',
    ink: '#F8F4FF',
    inkSoft: '#D6CBF2',
    inkDim: '#ADA0D4',
    accent: '#2BE0F5',
    onAccent: '#04212A',
    accentInk: '#5CEBFA',
    success: '#5CF0A8',
    warning: '#FFD04A',
    danger: '#FF7A9C',
    info: '#8FB8FF',
    header: '#1B1040',
    onHeader: '#F8F4FF',
    onHeaderDim: '#C6B8EC',
  },
  font: 'Lobster_400Regular',
  fontScale: 1.04,
  corners: 'round',
  art: 'lane',
};
