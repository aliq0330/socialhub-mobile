import type { KitSpec } from '../../kit/useMatchKit';

export type KorebeSound = 'tap' | 'tick' | 'bad' | 'win' | 'lose' | 'cheer' | 'bump' | 'handclap' | 'giggle' | 'whoosh' | 'gong' | 'lokum' | 'heart' | 'footstep' | 'seized' | 'good';

export const korebeKit: KitSpec<KorebeSound> = {
  id: 'korebe',
  is3d: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'figure', kind: 'choice', options: ['girl', 'boy'], default: 'girl' },
    { key: 'hour', kind: 'choice', options: ['day', 'night'], default: 'day' },
    { key: 'camera', kind: 'choice', options: ['wide', 'near'], default: 'wide' },
    { key: 'blindfold', kind: 'choice', options: ['dark', 'normal', 'light'], default: 'normal' },
    { key: 'run', kind: 'choice', options: ['hold', 'toggle'], default: 'hold' },
    { key: 'stick', kind: 'choice', options: ['free', 'fixed'], default: 'free' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'rings', kind: 'toggle', default: true },
    { key: 'shake', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/korebe.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      bump: require('../../../../../assets/games/audio/fx_bump.m4a') as number,
      handclap: require('../../../../../assets/games/audio/fx_handclap.m4a') as number,
      giggle: require('../../../../../assets/games/audio/fx_giggle.m4a') as number,
      whoosh: require('../../../../../assets/games/audio/fx_whoosh.m4a') as number,
      gong: require('../../../../../assets/games/audio/fx_gong.m4a') as number,
      lokum: require('../../../../../assets/games/audio/fx_lokum.m4a') as number,
      heart: require('../../../../../assets/games/audio/fx_heart.m4a') as number,
      footstep: require('../../../../../assets/games/audio/fx_footstep.m4a') as number,
      seized: require('../../../../../assets/games/audio/fx_seized.m4a') as number,
    },
  },
};
