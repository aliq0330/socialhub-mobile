import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type PistiSound = 'tap' | 'turn' | 'card' | 'shuffle' | 'trick' | 'pisti' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const pistiKit: KitSpec<PistiSound> = {
  id: 'pisti',
  is3d: false,
  options: [
    { key: 'face', kind: 'choice', options: ['classic', 'big', 'night'], default: 'classic' },
    { key: 'back', kind: 'choice', options: ['star', 'royal', 'wave'], default: 'star' },
    { key: 'scene', kind: 'choice', options: ['sunset', 'ocean', 'neon'], default: 'sunset' },
    { key: 'fourColors', kind: 'toggle', default: false },
    { key: 'counter', kind: 'toggle', default: true },
    { key: 'messy', kind: 'toggle', default: true },
    { key: 'glow', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/pisti.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_shuffle.m4a') as number,
      trick: require('../../../../../assets/games/audio/fx_trick.m4a') as number,
      pisti: require('../../../../../assets/games/audio/fx_pistihit.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
