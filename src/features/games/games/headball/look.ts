import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Match day on an old poster: grass green ground, sunny yellow, red scarf. */
export const headballLook: GameLook = {
  id: 'headball',
  isDark: true,
  colors: {
    ground: '#0B3B22',
    surface: '#115030',
    well: '#072816',
    raised: '#1A6640',
    line: '#23784C',
    lineStrong: '#4FB37E',
    ink: '#FFFDF0',
    inkSoft: '#D5EFDC',
    inkDim: '#B2DBC0',
    accent: '#FFE03D',
    onAccent: '#1C2600',
    accentInk: '#FFE763',
    success: '#A4F56A',
    warning: '#FFC65A',
    danger: '#FFB3A6',
    info: '#A6E2FF',
    header: '#C8232C',
    onHeader: '#FFFDF0',
    onHeaderDim: '#FFE3DC',
  },
  font: 'Lalezar_400Regular',
  fontScale: 1.12,
  corners: 'round',
  art: 'pitch',
};
