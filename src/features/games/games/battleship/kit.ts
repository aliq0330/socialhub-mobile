import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type BattleSound = 'tap' | 'turn' | 'place' | 'swap' | 'cannon' | 'splash' | 'boom' | 'sink' | 'sonar' | 'bad' | 'win' | 'lose' | 'tick';

export const battleshipKit: KitSpec<BattleSound> = {
  id: 'battleship',
  is3d: false,
  decor: ['waves', 'sweep'],
  without: ['confirm'],
  options: [
    { key: 'sea', kind: 'choice', options: ['night', 'dawn', 'sonar'], default: 'night' },
    { key: 'aim', kind: 'choice', options: ['safe', 'quick'], default: 'safe' },
    { key: 'follow', kind: 'toggle', default: true },
    { key: 'letters', kind: 'toggle', default: true },
    { key: 'sweep', kind: 'toggle', default: true },
    { key: 'waves', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/battleship.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      place: require('../../../../../assets/games/audio/fx_place.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
      cannon: require('../../../../../assets/games/audio/fx_cannon.m4a') as number,
      splash: require('../../../../../assets/games/audio/fx_splash.m4a') as number,
      boom: require('../../../../../assets/games/audio/fx_boom.m4a') as number,
      sink: require('../../../../../assets/games/audio/fx_sink.m4a') as number,
      sonar: require('../../../../../assets/games/audio/fx_sonar.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
    },
  },
};
