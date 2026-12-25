import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type HoopsSound = 'tap' | 'turn' | 'throw' | 'bounce' | 'swish' | 'rim' | 'board' | 'buzzer' | 'cheer' | 'fire' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const hoopsKit: KitSpec<HoopsSound> = {
  id: 'hoops',
  is3d: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'upright' },
    { key: 'court', kind: 'choice', options: ['arena', 'street', 'neon'], default: 'arena' },
    { key: 'ball', kind: 'choice', options: ['classic', 'tricolor', 'neon'], default: 'classic' },
    { key: 'net', kind: 'choice', options: ['white', 'chain', 'color'], default: 'white' },
    { key: 'meter', kind: 'choice', options: ['right', 'left'], default: 'right' },
    { key: 'guide', kind: 'toggle', default: true },
    { key: 'rivals', kind: 'toggle', default: true },
    { key: 'trail', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/hoops.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      throw: require('../../../../../assets/games/audio/fx_throw.m4a') as number,
      bounce: require('../../../../../assets/games/audio/fx_bounce.m4a') as number,
      swish: require('../../../../../assets/games/audio/fx_swish.m4a') as number,
      rim: require('../../../../../assets/games/audio/fx_rim.m4a') as number,
      board: require('../../../../../assets/games/audio/fx_board.m4a') as number,
      buzzer: require('../../../../../assets/games/audio/fx_buzzer.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      fire: require('../../../../../assets/games/audio/fx_fire.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
