import type { KitSpec } from '../../kit/useMatchKit';

 
export type DominoSound = 'tap' | 'turn' | 'lay' | 'take' | 'pass' | 'good' | 'bad' | 'win' | 'lose';

export const dominoKit: KitSpec<DominoSound> = {
  id: 'domino',
  is3d: true,
  zoom: true,
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'low', 'top'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['fireside', 'umbrellas', 'tavern'], default: 'fireside' },
    { key: 'tiles', kind: 'choice', options: ['ivory', 'colors', 'night'], default: 'ivory' },
    { key: 'table', kind: 'choice', options: ['walnut', 'felt', 'marble'], default: 'walnut' },
    { key: 'sort', kind: 'toggle', default: true },
    { key: 'autoDraw', kind: 'toggle', default: false },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/domino.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      lay: require('../../../../../assets/games/audio/fx_domino.m4a') as number,
      take: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      pass: require('../../../../../assets/games/audio/fx_knock.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
