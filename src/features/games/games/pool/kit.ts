import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type PoolSound = 'tap' | 'turn' | 'cue' | 'click' | 'rail' | 'pot' | 'chalk' | 'good' | 'bad' | 'win' | 'lose';

export const poolKit: KitSpec<PoolSound> = {
  id: 'pool',
  is3d: true,
  without: ['confirm'],
  options: [
    { key: 'cloth', kind: 'choice', options: ['green', 'blue', 'wine', 'slate'], default: 'green' },
    { key: 'wood', kind: 'choice', options: ['walnut', 'ebony', 'white'], default: 'walnut' },
    { key: 'cue', kind: 'choice', options: ['maple', 'ebony', 'neon'], default: 'maple' },
    { key: 'view', kind: 'choice', options: ['top', 'cue'], default: 'top' },
    { key: 'aim', kind: 'choice', options: ['fine', 'normal', 'fast'], default: 'normal' },
    { key: 'shoot', kind: 'choice', options: ['release', 'button'], default: 'release' },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/pool.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      cue: require('../../../../../assets/games/audio/fx_cue.m4a') as number,
      click: require('../../../../../assets/games/audio/fx_click.m4a') as number,
      rail: require('../../../../../assets/games/audio/fx_rail.m4a') as number,
      pot: require('../../../../../assets/games/audio/fx_pot.m4a') as number,
      chalk: require('../../../../../assets/games/audio/fx_chalk.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
