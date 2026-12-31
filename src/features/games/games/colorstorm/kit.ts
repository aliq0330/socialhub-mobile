import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type StormSound = 'tap' | 'turn' | 'card' | 'shuffle' | 'deal' | 'gust' | 'whirl' | 'hail' | 'thunder' | 'last' | 'caught' | 'good' | 'bad' | 'win' | 'lose';

export const colorstormKit: KitSpec<StormSound> = {
  id: 'colorstorm',
  is3d: false,
  decor: ['motes'],
  options: [
    { key: 'pack', kind: 'choice', options: ['bold', 'paper', 'night'], default: 'bold' },
    { key: 'cover', kind: 'choice', options: ['storm', 'wave', 'sun'], default: 'storm' },
    { key: 'weather', kind: 'choice', options: ['storm', 'sea', 'city'], default: 'storm' },
    { key: 'glow', kind: 'toggle', default: true },
    { key: 'motes', kind: 'toggle', default: true },
    { key: 'messy', kind: 'toggle', default: true },
    { key: 'ring', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/colorstorm.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_shuffle.m4a') as number,
      deal: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
      gust: require('../../../../../assets/games/audio/fx_gust.m4a') as number,
      whirl: require('../../../../../assets/games/audio/fx_whirl.m4a') as number,
      hail: require('../../../../../assets/games/audio/fx_hail.m4a') as number,
      thunder: require('../../../../../assets/games/audio/fx_thunder.m4a') as number,
      last: require('../../../../../assets/games/audio/fx_last.m4a') as number,
      caught: require('../../../../../assets/games/audio/fx_caught.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
