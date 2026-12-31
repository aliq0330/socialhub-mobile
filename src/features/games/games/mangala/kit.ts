import type { KitSpec } from '../../kit/useMatchKit';

 
export type MangalaSound = 'tap' | 'turn' | 'stone' | 'store' | 'lift' | 'take' | 'good' | 'bad' | 'win' | 'lose';

export const mangalaKit: KitSpec<MangalaSound> = {
  id: 'mangala',
  is3d: true,
  zoom: true,
  options: [
    { key: 'lie', kind: 'choice', options: ['upright', 'across'], default: 'upright' },
    { key: 'view', kind: 'choice', options: ['seat', 'low', 'top'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['garden', 'lounge', 'market'], default: 'garden' },
    { key: 'board', kind: 'choice', options: ['walnut', 'olive', 'marble'], default: 'walnut' },
    { key: 'stones', kind: 'choice', options: ['glass', 'river', 'amber'], default: 'glass' },
    { key: 'table', kind: 'choice', options: ['oak', 'walnut', 'nero'], default: 'oak' },
    { key: 'numbers', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/mangala.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      stone: require('../../../../../assets/games/audio/fx_pebble.m4a') as number,
      store: require('../../../../../assets/games/audio/fx_store.m4a') as number,
      lift: require('../../../../../assets/games/audio/fx_scoop.m4a') as number,
      take: require('../../../../../assets/games/audio/fx_line.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
