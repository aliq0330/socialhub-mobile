import type { KitSpec } from '../../kit/useMatchKit';

 
export type BluffSound = 'tap' | 'turn' | 'card' | 'shuffle' | 'call' | 'honest' | 'caught' | 'take' | 'burn' | 'pass' | 'last' | 'good' | 'bad' | 'win' | 'lose';

export const bluffKit: KitSpec<BluffSound> = {
  id: 'bluff',
  is3d: true,
  zoom: true,
  without: ['confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'upright' },
    { key: 'view', kind: 'choice', options: ['seat', 'low', 'top'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['tavern', 'fireside', 'arena'], default: 'tavern' },
    { key: 'table', kind: 'choice', options: ['felt', 'walnut', 'velvet'], default: 'felt' },
    { key: 'face', kind: 'choice', options: ['classic', 'big', 'night'], default: 'classic' },
    { key: 'back', kind: 'choice', options: ['star', 'royal', 'wave'], default: 'star' },
    { key: 'order', kind: 'choice', options: ['rank', 'suit'], default: 'rank' },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/bluff.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_shuffle.m4a') as number,
      call: require('../../../../../assets/games/audio/fx_gavel.m4a') as number,
      honest: require('../../../../../assets/games/audio/fx_reveal.m4a') as number,
      caught: require('../../../../../assets/games/audio/fx_caught.m4a') as number,
      take: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      burn: require('../../../../../assets/games/audio/fx_whoosh.m4a') as number,
      pass: require('../../../../../assets/games/audio/fx_knock.m4a') as number,
      last: require('../../../../../assets/games/audio/fx_heart.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
