import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** The hall after midnight: green cloth under a low lamp, everything around it dark, chalk blue on the tip. */
export const poolLook: GameLook = {
  id: 'pool',
  isDark: true,
  colors: {
    ground: '#0A1C17',
    surface: '#112B23',
    well: '#081511',
    raised: '#1A3D32',
    line: '#29594A',
    lineStrong: '#44806D',
    ink: '#F1FFF8',
    inkSoft: '#C4E4D7',
    inkDim: '#98C2B2',
    accent: '#56C2EE',
    onAccent: '#04202C',
    accentInk: '#86D6F7',
    success: '#7FE0A0',
    warning: '#F2C66A',
    danger: '#FF9A8D',
    info: '#8FD0FF',
    header: '#0F4A38',
    onHeader: '#F1FFF8',
    onHeaderDim: '#BFE6D6',
  },
  font: 'CarterOne_400Regular',
  fontScale: 0.92,
  corners: 'round',
  art: 'balls',
};
