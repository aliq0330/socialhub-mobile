import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type GolfSound = 'tap' | 'turn' | 'putt' | 'cup' | 'bump' | 'sand' | 'splash' | 'swap' | 'place' | 'good' | 'bad' | 'win' | 'lose';

export const golfKit: KitSpec<GolfSound> = {
  id: 'golf',
  is3d: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'upright' },
    { key: 'time', kind: 'choice', options: ['day', 'sunset', 'night'], default: 'day' },
    { key: 'wall', kind: 'choice', options: ['wood', 'white', 'candy'], default: 'wood' },
    { key: 'view', kind: 'choice', options: ['course', 'follow', 'top'], default: 'course' },
    { key: 'aim', kind: 'choice', options: ['ball', 'anywhere'], default: 'ball' },
    { key: 'preview', kind: 'toggle', default: true },
    { key: 'trail', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/golf.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      putt: require('../../../../../assets/games/audio/fx_putt.m4a') as number,
      cup: require('../../../../../assets/games/audio/fx_cup.m4a') as number,
      bump: require('../../../../../assets/games/audio/fx_bump.m4a') as number,
      sand: require('../../../../../assets/games/audio/fx_sand.m4a') as number,
      splash: require('../../../../../assets/games/audio/fx_splash.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
      place: require('../../../../../assets/games/audio/fx_place.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
