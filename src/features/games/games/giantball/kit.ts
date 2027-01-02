import type { KitSpec } from '../../kit/useMatchKit';
import { HOOK_IDS } from './engine/places';
import { giantballKeys } from './keys';

export type GiantballSound = 'tap' | 'tick' | 'win' | 'lose' | 'cheer' | 'roar' | 'whistle' | 'horn' | 'boom' | 'bounce' | 'bar' | 'jump' | 'fire' | 'whoosh' | 'power' | 'footstep' | 'grapple' | 'thump' | 'crash' | 'glove' | 'tackle' | 'bigkick';

export const giantballKit: KitSpec<GiantballSound> = {
  id: 'giantball',
  is3d: true,
  keys: giantballKeys,
  zoom: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'follow', kind: 'choice', options: ['ball', 'free'], default: 'ball' },
    { key: 'turn', kind: 'choice', options: ['slow', 'normal', 'fast'], default: 'normal' },
    { key: 'guide', kind: 'toggle', default: true },
    { key: 'names', kind: 'toggle', default: true },
    { key: 'trails', kind: 'toggle', default: true },
    { key: 'stick', kind: 'choice', options: ['free', 'fixed'], default: 'free' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'shake', kind: 'toggle', default: true },
    { key: 'hook', kind: 'choice', options: [...HOOK_IDS], default: 'long', quiet: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/giantball.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      roar: require('../../../../../assets/games/audio/fx_roar.m4a') as number,
      whistle: require('../../../../../assets/games/audio/fx_whistle.m4a') as number,
      horn: require('../../../../../assets/games/audio/fx_horn.m4a') as number,
      boom: require('../../../../../assets/games/audio/fx_boom.m4a') as number,
      bounce: require('../../../../../assets/games/audio/fx_bounce.m4a') as number,
      bar: require('../../../../../assets/games/audio/fx_bar.m4a') as number,
      jump: require('../../../../../assets/games/audio/fx_jump.m4a') as number,
      fire: require('../../../../../assets/games/audio/fx_fire.m4a') as number,
      whoosh: require('../../../../../assets/games/audio/fx_whoosh.m4a') as number,
      power: require('../../../../../assets/games/audio/fx_power.m4a') as number,
      footstep: require('../../../../../assets/games/audio/fx_footstep.m4a') as number,
      grapple: require('../../../../../assets/games/audio/fx_grapple.m4a') as number,
      thump: require('../../../../../assets/games/audio/fx_thump.m4a') as number,
      crash: require('../../../../../assets/games/audio/fx_crash.m4a') as number,
      glove: require('../../../../../assets/games/audio/fx_glove.m4a') as number,
      tackle: require('../../../../../assets/games/audio/fx_tackle.m4a') as number,
      bigkick: require('../../../../../assets/games/audio/fx_bigkick.m4a') as number,
    },
  },
};
