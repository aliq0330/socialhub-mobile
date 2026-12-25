import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type BowlingSound = 'tap' | 'turn' | 'lane' | 'pins' | 'clack' | 'gutter' | 'machine' | 'strike' | 'spare' | 'cheer' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const bowlingKit: KitSpec<BowlingSound> = {
  id: 'bowling',
  is3d: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'upright' },
    { key: 'hall', kind: 'choice', options: ['neon', 'retro', 'arena'], default: 'neon' },
    { key: 'ball', kind: 'choice', options: ['ocean', 'ruby', 'onyx'], default: 'ocean' },
    { key: 'pins', kind: 'choice', options: ['classic', 'blue', 'mint'], default: 'classic' },
    { key: 'spin', kind: 'choice', options: ['swipe', 'buttons'], default: 'swipe' },
    { key: 'guide', kind: 'toggle', default: true },
    { key: 'follow', kind: 'toggle', default: true },
    { key: 'slow', kind: 'toggle', default: true },
    { key: 'rivals', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/bowling.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      lane: require('../../../../../assets/games/audio/fx_lane.m4a') as number,
      pins: require('../../../../../assets/games/audio/fx_pins.m4a') as number,
      clack: require('../../../../../assets/games/audio/fx_clack.m4a') as number,
      gutter: require('../../../../../assets/games/audio/fx_gutter.m4a') as number,
      machine: require('../../../../../assets/games/audio/fx_machine.m4a') as number,
      strike: require('../../../../../assets/games/audio/fx_strike.m4a') as number,
      spare: require('../../../../../assets/games/audio/fx_spare.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
