import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** Word chain is a school blackboard in a wooden frame, written in coloured chalk. */
export const wordChainLook: GameLook = {
  id: 'word_chain',
  isDark: true,
  colors: {
    ground: '#1E3B34',
    surface: '#284B42',
    well: '#18312B',
    raised: '#35604F',
    line: '#3F6A5D',
    lineStrong: '#5F8C7D',
    ink: '#F6F4EA',
    inkSoft: '#D2DED3',
    inkDim: '#A9C0B4',
    accent: '#F7D774',
    onAccent: '#1B2A20',
    accentInk: '#F7D774',
    success: '#A6E3A1',
    warning: '#F7B267',
    danger: '#FFA3A3',
    info: '#A9D6F5',
    header: '#18312B',
    onHeader: '#F6F4EA',
    onHeaderDim: '#D2DED3',
  },
  font: 'PatrickHand_400Regular',
  fontScale: 1.12,
  corners: 'soft',
  art: 'chalkboard',
};
