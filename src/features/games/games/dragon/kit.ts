import type { KitSpec } from '../../kit/useMatchKit';

export type DragonSound = 'tap' | 'tick' | 'good' | 'win' | 'lose' | 'cheer' | 'bump' | 'whoosh' | 'footstep' | 'jump' | 'roar' | 'fire' | 'crack' | 'shatter' | 'chime' | 'sizzle' | 'horn';

export const dragonKit: KitSpec<DragonSound> = {
  id: 'dragon',
  is3d: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'camera', kind: 'choice', options: ['near', 'normal', 'far'], default: 'normal' },
    { key: 'stick', kind: 'choice', options: ['free', 'fixed'], default: 'free' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'names', kind: 'toggle', default: true },
    { key: 'ladder', kind: 'toggle', default: true },
    { key: 'shake', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/dragon.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      bump: require('../../../../../assets/games/audio/fx_bump.m4a') as number,
      whoosh: require('../../../../../assets/games/audio/fx_whoosh.m4a') as number,
      footstep: require('../../../../../assets/games/audio/fx_footstep.m4a') as number,
      jump: require('../../../../../assets/games/audio/fx_jump.m4a') as number,
      roar: require('../../../../../assets/games/audio/fx_dragonroar.m4a') as number,
      fire: require('../../../../../assets/games/audio/fx_dragonfire.m4a') as number,
      crack: require('../../../../../assets/games/audio/fx_glasscrack.m4a') as number,
      shatter: require('../../../../../assets/games/audio/fx_shatter.m4a') as number,
      chime: require('../../../../../assets/games/audio/fx_glasschime.m4a') as number,
      sizzle: require('../../../../../assets/games/audio/fx_sizzle.m4a') as number,
      horn: require('../../../../../assets/games/audio/fx_horn.m4a') as number,
    },
  },
};
