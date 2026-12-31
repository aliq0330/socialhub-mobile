import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type VampireSound = 'tap' | 'howl' | 'rooster' | 'bite' | 'gavel' | 'bubble' | 'card' | 'shot' | 'turn' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const vampireKit: KitSpec<VampireSound> = {
  id: 'vampire',
  is3d: false,
  decor: ['bats'],
  without: ['hints'],
  options: [
    { key: 'scene', kind: 'choice', options: ['village', 'castle', 'forest'], default: 'village' },
    { key: 'moon', kind: 'choice', options: ['silver', 'blood', 'honey'], default: 'silver' },
    { key: 'bats', kind: 'toggle', default: true },
    { key: 'secret', kind: 'toggle', default: true },
    { key: 'voices', kind: 'toggle', default: true },
    { key: 'journal', kind: 'toggle', default: true },
    { key: 'lastTen', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/vampire.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      howl: require('../../../../../assets/games/audio/fx_howl.m4a') as number,
      rooster: require('../../../../../assets/games/audio/fx_rooster.m4a') as number,
      bite: require('../../../../../assets/games/audio/fx_bite.m4a') as number,
      gavel: require('../../../../../assets/games/audio/fx_gavel.m4a') as number,
      bubble: require('../../../../../assets/games/audio/fx_bubble.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shot: require('../../../../../assets/games/audio/fx_cannon.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
