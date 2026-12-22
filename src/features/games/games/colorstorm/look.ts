import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A storm over the table: deep weather blue, chunky sign letters, one warm yellow like lightning. */
export const colorstormLook: GameLook = {
  id: 'colorstorm',
  isDark: true,
  colors: {
    ground: '#0C1838',
    surface: '#172754',
    well: '#071026',
    raised: '#22366E',
    line: '#304786',
    lineStrong: '#6680CC',
    ink: '#F6F8FF',
    inkSoft: '#CBD6F6',
    inkDim: '#A2B2E0',
    accent: '#FFC21F',
    onAccent: '#241800',
    accentInk: '#FFD04F',
    success: '#4FE39A',
    warning: '#FFB13D',
    danger: '#FF8080',
    info: '#7CC2FF',
    header: '#172754',
    onHeader: '#F6F8FF',
    onHeaderDim: '#BCC9F0',
  },
  font: 'Bungee_400Regular',
  fontScale: 0.86,
  corners: 'round',
  art: 'storm',
};
