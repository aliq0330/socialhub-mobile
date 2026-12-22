import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type SketchSound = 'tap' | 'turn' | 'draw' | 'swap' | 'guessed' | 'close' | 'like' | 'reveal' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const sketchKit: KitSpec<SketchSound> = {
  id: 'sketch',
  is3d: false,
  without: ['confirm'],
  options: [
    { key: 'paper', kind: 'choice', options: ['white', 'dots', 'grid', 'kraft'], default: 'white' },
    { key: 'hand', kind: 'choice', options: ['right', 'left'], default: 'right' },
    { key: 'steady', kind: 'toggle', default: true },
    { key: 'scratch', kind: 'toggle', default: true },
    { key: 'feed', kind: 'toggle', default: true },
    { key: 'keyboard', kind: 'toggle', default: true },
    { key: 'lastTen', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/sketch.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      draw: require('../../../../../assets/games/audio/fx_draw.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
      guessed: require('../../../../../assets/games/audio/fx_guessed.m4a') as number,
      close: require('../../../../../assets/games/audio/fx_close.m4a') as number,
      like: require('../../../../../assets/games/audio/fx_bubble.m4a') as number,
      reveal: require('../../../../../assets/games/audio/fx_stamp.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
