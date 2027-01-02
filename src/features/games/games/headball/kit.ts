import type { KitSpec } from '../../kit/useMatchKit';
import { SKILLS } from './engine/skills';
import { headballKeys } from './keys';

/* eslint-disable @typescript-eslint/no-require-imports */
export type HeadballSound = 'tap' | 'kickball' | 'bonk' | 'bounce' | 'bar' | 'jump' | 'whistle' | 'roar' | 'cheer' | 'power' | 'ice' | 'fire' | 'bump' | 'tick' | 'bad' | 'win' | 'lose';

export const headballKit: KitSpec<HeadballSound> = {
  id: 'headball',
  is3d: true,
  keys: headballKeys,
  without: ['speed', 'confirm', 'zoom'],
  options: [
    { key: 'skillA', kind: 'choice', options: [...SKILLS], default: 'super', quiet: true },
    { key: 'skillB', kind: 'choice', options: [...SKILLS], default: 'echo', quiet: true },
    { key: 'head', kind: 'choice', options: ['me', 'short', 'mohawk', 'curly', 'beard', 'cap', 'ponytail'], default: 'me' },
    { key: 'skin', kind: 'choice', options: ['light', 'tan', 'brown', 'dark'], default: 'tan' },
    { key: 'shirt', kind: 'choice', options: ['red', 'yellow', 'green', 'purple', 'stripes'], default: 'red' },
    { key: 'stadium', kind: 'choice', options: ['night', 'day', 'sunset', 'snow'], default: 'night' },
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'camera', kind: 'choice', options: ['follow', 'full'], default: 'follow' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'labels', kind: 'toggle', default: true },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'trail', kind: 'toggle', default: true },
    { key: 'shake', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/headball.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      kickball: require('../../../../../assets/games/audio/fx_kickball.m4a') as number,
      bonk: require('../../../../../assets/games/audio/fx_bonk.m4a') as number,
      bounce: require('../../../../../assets/games/audio/fx_bounce.m4a') as number,
      bar: require('../../../../../assets/games/audio/fx_bar.m4a') as number,
      jump: require('../../../../../assets/games/audio/fx_jump.m4a') as number,
      whistle: require('../../../../../assets/games/audio/fx_whistle.m4a') as number,
      roar: require('../../../../../assets/games/audio/fx_roar.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      power: require('../../../../../assets/games/audio/fx_power.m4a') as number,
      ice: require('../../../../../assets/games/audio/fx_ice.m4a') as number,
      fire: require('../../../../../assets/games/audio/fx_fire.m4a') as number,
      bump: require('../../../../../assets/games/audio/fx_bump.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
