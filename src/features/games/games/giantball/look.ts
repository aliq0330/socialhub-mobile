import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A street at night before the match: deep violet blue, neon turquoise, a warm red, heavy slanted letters. */
export const giantballLook: GameLook = {
  id: 'giantball',
  isDark: true,
  colors: {
    ground: '#0C0A24',
    surface: '#171338',
    well: '#080618',
    raised: '#251E52',
    line: '#352C6E',
    lineStrong: '#6A5BC4',
    ink: '#F7F4FF',
    inkSoft: '#D9D2F5',
    inkDim: '#B0A6DA',
    accent: '#4DF0E0',
    onAccent: '#04231F',
    accentInk: '#6FF5E8',
    success: '#6FF0AE',
    warning: '#FFC857',
    danger: '#FF8C7A',
    info: '#8CC8FF',
    header: '#33176B',
    onHeader: '#FBF8FF',
    onHeaderDim: '#D3C6F7',
  },
  font: 'Kanit_900Black_Italic',
  fontScale: 1,
  corners: 'soft',
  art: 'giantball',
};
