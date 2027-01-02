import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type HockeySound = 'tap' | 'puck' | 'boards' | 'horn' | 'power' | 'whistle' | 'tick' | 'cheer' | 'bad' | 'win' | 'lose' | 'heart' | 'bubble' | 'swish' | 'fall' | 'launch';

export const hockeyKit: KitSpec<HockeySound> = {
  id: 'hockey',
  is3d: true,
  without: ['speed', 'confirm', 'zoom'],
  options: [
    { key: 'table', kind: 'choice', options: ['place', 'neon', 'ice', 'space', 'retro'], default: 'place' },
    { key: 'color', kind: 'choice', options: ['red', 'orange', 'green', 'pink', 'gold'], default: 'red' },
    { key: 'mallet', kind: 'choice', options: ['classic', 'flat', 'crown'], default: 'classic' },
    { key: 'puck', kind: 'choice', options: ['table'], default: 'table' },
    { key: 'tail', kind: 'choice', options: ['plain'], default: 'plain' },
    { key: 'flash', kind: 'choice', options: ['side'], default: 'side' },
    { key: 'club', kind: 'choice', options: ['even', 'heavy', 'light', 'wide'], default: 'even', quiet: true },
    { key: 'reach', kind: 'choice', options: ['near', 'normal', 'far'], default: 'normal' },
    { key: 'camera', kind: 'choice', options: ['player', 'top'], default: 'player' },
    { key: 'trail', kind: 'toggle', default: true },
    { key: 'shake', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/hockey.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      puck: require('../../../../../assets/games/audio/fx_puck.m4a') as number,
      boards: require('../../../../../assets/games/audio/fx_boards.m4a') as number,
      horn: require('../../../../../assets/games/audio/fx_horn.m4a') as number,
      power: require('../../../../../assets/games/audio/fx_power.m4a') as number,
      whistle: require('../../../../../assets/games/audio/fx_whistle.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      heart: require('../../../../../assets/games/audio/fx_heart.m4a') as number,
      bubble: require('../../../../../assets/games/audio/fx_bubble.m4a') as number,
      swish: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      fall: require('../../../../../assets/games/audio/fx_sink.m4a') as number,
      launch: require('../../../../../assets/games/audio/fx_launch.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
