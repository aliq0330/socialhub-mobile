import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** The quiz is a theatre: velvet curtain, a marquee board framed with bulbs that go out as the time runs, brass and ivory. */
export const triviaLook: GameLook = {
  id: 'trivia',
  isDark: true,
  colors: {
    ground: '#2E0618',
    surface: '#4A0D28',
    well: '#3B0920',
    raised: '#6E1539',
    line: '#7A2146',
    lineStrong: '#A03A62',
    ink: '#FFF4E0',
    inkSoft: '#EBCFC4',
    inkDim: '#D0A9AD',
    accent: '#FFC64A',
    onAccent: '#2A0A14',
    accentInk: '#FFD98A',
    success: '#7CE0A8',
    warning: '#FFB45C',
    danger: '#FF9AA5',
    info: '#9CCBFF',
    header: '#6E1539',
    onHeader: '#FFF4E0',
    onHeaderDim: '#F0CFC4',
  },
  font: 'Righteous_400Regular',
  fontScale: 0.94,
  corners: 'round',
  art: 'curtain',
};
