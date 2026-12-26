import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A neighbourhood in the evening sun: deep police blue, street-lamp amber, chalk white, letters as on an old shop sign. */
export const copsrobbersLook: GameLook = {
  id: 'copsrobbers',
  isDark: true,
  colors: {
    ground: '#0E1A2E',
    surface: '#17273F',
    well: '#0A1322',
    raised: '#223856',
    line: '#30496C',
    lineStrong: '#5D7EAA',
    ink: '#FFF8EA',
    inkSoft: '#E3DCCB',
    inkDim: '#AFB9C9',
    accent: '#FFB53A',
    onAccent: '#2A1700',
    accentInk: '#FFC96B',
    success: '#7DE29A',
    warning: '#FFD15C',
    danger: '#FF8E80',
    info: '#8FC4FF',
    header: '#1D4C8F',
    onHeader: '#FFFBF2',
    onHeaderDim: '#CADCF5',
  },
  font: 'Grandstander_900Black',
  fontScale: 1,
  corners: 'soft',
  art: 'neighbourhood',
};
