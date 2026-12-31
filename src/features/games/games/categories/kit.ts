import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type CategoriesSound = 'tap' | 'spin' | 'pen' | 'stamp' | 'bell' | 'good' | 'bad' | 'win' | 'lose' | 'tick' | 'swap';

export const categoriesKit: KitSpec<CategoriesSound> = {
  id: 'categories',
  is3d: false,
  decor: ['wheel'],
  without: ['confirm'],
  options: [
    { key: 'paper', kind: 'choice', options: ['lined', 'grid', 'kraft'], default: 'lined' },
    { key: 'ink', kind: 'choice', options: ['blue', 'black', 'green', 'purple'], default: 'blue' },
    { key: 'wheel', kind: 'toggle', default: true },
    { key: 'jump', kind: 'toggle', default: true },
    { key: 'book', kind: 'toggle', default: true },
    { key: 'lastTen', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/categories.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      spin: require('../../../../../assets/games/audio/fx_spin.m4a') as number,
      pen: require('../../../../../assets/games/audio/fx_pen.m4a') as number,
      stamp: require('../../../../../assets/games/audio/fx_stamp.m4a') as number,
      bell: require('../../../../../assets/games/audio/fx_schoolbell.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
    },
  },
};
