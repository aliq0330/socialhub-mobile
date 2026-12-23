import type { GameLook } from '../../../../core/theme/gameLook.ts';

/** A summer evening by the sea: deep blue, a red and a yellow disc. */
export const fourupLook: GameLook = {
  id: 'fourup',
  isDark: true,
  colors: {
    ground: '#07183F',
    surface: '#0F2760',
    well: '#050F2B',
    raised: '#183883',
    line: '#2A4E9E',
    lineStrong: '#5479C8',
    ink: '#F3F7FF',
    inkSoft: '#D2DFFA',
    inkDim: '#A5B9E4',
    accent: '#FFCB2E',
    onAccent: '#2A1D00',
    accentInk: '#FFD75E',
    success: '#8FE8B4',
    warning: '#FFD98A',
    danger: '#FFA3A3',
    info: '#9FDCFF',
    header: '#1546C0',
    onHeader: '#FFFFFF',
    onHeaderDim: '#D3E0FF',
  },
  font: 'AlfaSlabOne_400Regular',
  fontScale: 0.92,
  corners: 'round',
  art: 'discs',
};
