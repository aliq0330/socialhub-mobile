import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Holiday afternoon: fresh grass, a white score card, a red flag. */
export const golfLook: GameLook = {
  id: 'golf',
  isDark: false,
  colors: {
    ground: '#E4F5D8',
    surface: '#FFFFFF',
    well: '#D3EBC2',
    raised: '#F4FBEE',
    line: '#B9DBA2',
    lineStrong: '#7FB161',
    ink: '#12301A',
    inkSoft: '#2F4F35',
    inkDim: '#46664A',
    accent: '#1E7B34',
    onAccent: '#FFFFFF',
    accentInk: '#17652A',
    success: '#166B33',
    warning: '#8A5A00',
    danger: '#B3261E',
    info: '#0B5C94',
    header: '#1F6E3A',
    onHeader: '#FFFFFF',
    onHeaderDim: '#D8F3D6',
  },
  font: 'PaytoneOne_400Regular',
  fontScale: 0.92,
  corners: 'round',
  art: 'links',
};
