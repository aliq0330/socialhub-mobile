import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type ForbiddenSound = 'tap' | 'turn' | 'pop' | 'guess' | 'found' | 'stamp' | 'buzz' | 'swap' | 'steal' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const forbiddenKit: KitSpec<ForbiddenSound> = {
  id: 'forbidden',
  is3d: false,
  without: ['confirm'],
  options: [
    { key: 'poster', kind: 'choice', options: ['street', 'comic', 'kraft'], default: 'street' },
    { key: 'stamp', kind: 'choice', options: ['red', 'blue', 'black'], default: 'red' },
    { key: 'stage', kind: 'choice', options: ['wall', 'studio', 'roofs'], default: 'wall' },
    { key: 'warn', kind: 'toggle', default: true },
    { key: 'keyboard', kind: 'toggle', default: true },
    { key: 'lastTen', kind: 'toggle', default: true },
    { key: 'talk', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/forbidden.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      pop: require('../../../../../assets/games/audio/fx_bubble.m4a') as number,
      guess: require('../../../../../assets/games/audio/fx_click.m4a') as number,
      found: require('../../../../../assets/games/audio/fx_guessed.m4a') as number,
      stamp: require('../../../../../assets/games/audio/fx_slam.m4a') as number,
      buzz: require('../../../../../assets/games/audio/fx_buzz.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
      steal: require('../../../../../assets/games/audio/fx_steal.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
