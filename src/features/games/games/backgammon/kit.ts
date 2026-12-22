import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type TavlaSound = 'tap' | 'turn' | 'checker' | 'dice' | 'capture' | 'home' | 'good' | 'bad' | 'win' | 'lose';

export const backgammonKit: KitSpec<TavlaSound> = {
  id: 'backgammon',
  is3d: true,
  without: ['confirm'],
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'top'], default: 'seat' },
    { key: 'board', kind: 'choice', options: ['walnut', 'sedef', 'felt'], default: 'walnut' },
    { key: 'men', kind: 'choice', options: ['ivory', 'amber', 'sea'], default: 'ivory' },
    { key: 'table', kind: 'choice', options: ['walnut', 'velvet', 'oak'], default: 'velvet' },
    { key: 'oneTap', kind: 'toggle', default: false },
    { key: 'autoRoll', kind: 'toggle', default: false },
    { key: 'autoEnd', kind: 'toggle', default: false },
    { key: 'pips', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/backgammon.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      checker: require('../../../../../assets/games/audio/fx_checker.m4a') as number,
      dice: require('../../../../../assets/games/audio/fx_dice.m4a') as number,
      capture: require('../../../../../assets/games/audio/fx_capture.m4a') as number,
      home: require('../../../../../assets/games/audio/fx_home.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
