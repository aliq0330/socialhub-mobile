import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type BatakSound = 'tap' | 'turn' | 'card' | 'shuffle' | 'trick' | 'trump' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const batakKit: KitSpec<BatakSound> = {
  id: 'batak',
  is3d: false,
  decor: ['lamps'],
  options: [
    { key: 'face', kind: 'choice', options: ['classic', 'big', 'night'], default: 'classic' },
    { key: 'back', kind: 'choice', options: ['royal', 'wave', 'star'], default: 'royal' },
    { key: 'felt', kind: 'choice', options: ['emerald', 'midnight', 'ruby'], default: 'emerald' },
    { key: 'hand', kind: 'choice', options: ['rows', 'fan'], default: 'rows' },
    { key: 'fourColors', kind: 'toggle', default: true },
    { key: 'dimIllegal', kind: 'toggle', default: true },
    { key: 'autoLast', kind: 'toggle', default: true },
    { key: 'lamps', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/batak.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_shuffle.m4a') as number,
      trick: require('../../../../../assets/games/audio/fx_trick.m4a') as number,
      trump: require('../../../../../assets/games/audio/fx_home.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
