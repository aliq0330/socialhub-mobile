import type { KitSpec } from '../../kit/useMatchKit';
import { dodgeballKeys } from './keys';

export type DodgeballSound = 'tap' | 'tick' | 'good' | 'bad' | 'win' | 'lose' | 'whistle' | 'throwlow' | 'throwhigh' | 'smack' | 'grab' | 'perfect' | 'nearby' | 'skid' | 'jump' | 'thud' | 'bounce' | 'cheer' | 'footstep' | 'buzzer';

export const dodgeballKit: KitSpec<DodgeballSound> = {
  id: 'dodgeball',
  is3d: true,
  keys: dodgeballKeys,
  zoom: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'camera', kind: 'choice', options: ['normal', 'high'], default: 'normal' },
    { key: 'timing', kind: 'toggle', default: true },
    { key: 'names', kind: 'toggle', default: true },
    { key: 'stick', kind: 'choice', options: ['free', 'fixed'], default: 'free' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'shake', kind: 'toggle', default: true },
    { key: 'flash', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/dodgeball.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      whistle: require('../../../../../assets/games/audio/fx_whistle.m4a') as number,
      throwlow: require('../../../../../assets/games/audio/fx_whoosh.m4a') as number,
      throwhigh: require('../../../../../assets/games/audio/fx_energy.m4a') as number,
      smack: require('../../../../../assets/games/audio/fx_smack.m4a') as number,
      grab: require('../../../../../assets/games/audio/fx_grab.m4a') as number,
      perfect: require('../../../../../assets/games/audio/fx_perfect.m4a') as number,
      nearby: require('../../../../../assets/games/audio/fx_flyby.m4a') as number,
      skid: require('../../../../../assets/games/audio/fx_skid.m4a') as number,
      jump: require('../../../../../assets/games/audio/fx_jump.m4a') as number,
      thud: require('../../../../../assets/games/audio/fx_bump.m4a') as number,
      bounce: require('../../../../../assets/games/audio/fx_bounce.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      footstep: require('../../../../../assets/games/audio/fx_footstep.m4a') as number,
      buzzer: require('../../../../../assets/games/audio/fx_buzzer.m4a') as number,
    },
  },
};
