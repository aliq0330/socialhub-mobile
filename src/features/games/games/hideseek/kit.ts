import type { KitSpec } from '../../kit/useMatchKit';
import { hideseekKeys } from './keys';

export type HideSound = 'tap' | 'tick' | 'bad' | 'win' | 'lose' | 'cheer' | 'bump' | 'whoosh' | 'gong' | 'heart' | 'footstep' | 'seized' | 'good' | 'poof' | 'sonar' | 'dazed' | 'shock' | 'boards' | 'gust' | 'howl' | 'schoolbell';

export const hideseekKit: KitSpec<HideSound> = {
  id: 'hideseek',
  is3d: true,
  keys: hideseekKeys,
  zoom: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'figure', kind: 'choice', options: ['mine', 'girl', 'boy'], default: 'mine' },
    { key: 'side', kind: 'choice', options: ['any', 'hide', 'seek'], default: 'any' },
    { key: 'turn', kind: 'choice', options: ['slow', 'normal', 'fast'], default: 'normal' },
    { key: 'stick', kind: 'choice', options: ['free', 'fixed'], default: 'free' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'marks', kind: 'toggle', default: true },
    // chosen in the match itself (`view/TrickPick.tsx`); kept so that the next match begins with them
    { key: 'hideTrick', kind: 'choice', options: ['copy', 'still', 'voice'], default: 'copy', quiet: true },
    { key: 'seekTrick', kind: 'choice', options: ['dust', 'bell', 'camera'], default: 'dust', quiet: true },
    { key: 'shake', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/hideseek.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      cheer: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      bump: require('../../../../../assets/games/audio/fx_bump.m4a') as number,
      whoosh: require('../../../../../assets/games/audio/fx_whoosh.m4a') as number,
      gong: require('../../../../../assets/games/audio/fx_gong.m4a') as number,
      heart: require('../../../../../assets/games/audio/fx_heart.m4a') as number,
      footstep: require('../../../../../assets/games/audio/fx_footstep.m4a') as number,
      seized: require('../../../../../assets/games/audio/fx_seized.m4a') as number,
      poof: require('../../../../../assets/games/audio/fx_poof.m4a') as number,
      sonar: require('../../../../../assets/games/audio/fx_sonar.m4a') as number,
      dazed: require('../../../../../assets/games/audio/fx_dazed.m4a') as number,
      boards: require('../../../../../assets/games/audio/fx_boards.m4a') as number,
      gust: require('../../../../../assets/games/audio/fx_gust.m4a') as number,
      howl: require('../../../../../assets/games/audio/fx_howl.m4a') as number,
      schoolbell: require('../../../../../assets/games/audio/fx_schoolbell.m4a') as number,
      shock: require('../../../../../assets/games/audio/fx_shock.m4a') as number,
    },
  },
};
