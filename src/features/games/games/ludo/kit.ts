import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type LudoSound = 'tap' | 'turn' | 'place' | 'dice' | 'capture' | 'home' | 'good' | 'bad' | 'win' | 'lose' | 'swap';

export const ludoKit: KitSpec<LudoSound> = {
  id: 'ludo',
  is3d: true,
  options: [
    { key: 'table', kind: 'choice', options: ['walnut', 'velvet', 'oak'], default: 'walnut' },
    { key: 'board', kind: 'choice', options: ['cream', 'night', 'candy'], default: 'cream' },
    { key: 'pawn', kind: 'choice', options: ['classic', 'round', 'tower'], default: 'classic' },
    { key: 'view', kind: 'choice', options: ['seat', 'top'], default: 'seat' },
    { key: 'autoRoll', kind: 'toggle', default: false },
    { key: 'autoMove', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/ludo.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      place: require('../../../../../assets/games/audio/fx_place.m4a') as number,
      dice: require('../../../../../assets/games/audio/fx_dice.m4a') as number,
      capture: require('../../../../../assets/games/audio/fx_capture.m4a') as number,
      home: require('../../../../../assets/games/audio/fx_home.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
    },
  },
};
