import type { KitSpec } from '../../kit/useMatchKit';

 
export type KingSound = 'tap' | 'turn' | 'card' | 'shuffle' | 'trick' | 'choose' | 'trump' | 'hit' | 'good' | 'bad' | 'win' | 'lose';

export const kingKit: KitSpec<KingSound> = {
  id: 'king',
  is3d: true,
  zoom: true,
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'low', 'top'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['ballroom', 'lounge', 'concert'], default: 'ballroom' },
    { key: 'table', kind: 'choice', options: ['velvet', 'felt', 'walnut'], default: 'velvet' },
    { key: 'face', kind: 'choice', options: ['classic', 'big', 'night'], default: 'classic' },
    { key: 'back', kind: 'choice', options: ['royal', 'wave', 'star'], default: 'royal' },
    { key: 'hand', kind: 'choice', options: ['fan', 'rows'], default: 'fan' },
    { key: 'dimIllegal', kind: 'toggle', default: true },
    { key: 'autoLast', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/king.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_shuffle.m4a') as number,
      trick: require('../../../../../assets/games/audio/fx_trick.m4a') as number,
      choose: require('../../../../../assets/games/audio/fx_crown.m4a') as number,
      trump: require('../../../../../assets/games/audio/fx_gong.m4a') as number,
      hit: require('../../../../../assets/games/audio/fx_thunder.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
