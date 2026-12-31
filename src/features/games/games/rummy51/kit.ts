import type { KitSpec } from '../../kit/useMatchKit';

 
export type RummySound = 'tap' | 'turn' | 'card' | 'shuffle' | 'draw' | 'take' | 'open' | 'meld' | 'swap' | 'good' | 'bad' | 'win' | 'lose';

export const rummy51Kit: KitSpec<RummySound> = {
  id: 'rummy51',
  is3d: true,
  zoom: true,
  without: ['confirm'],
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'low', 'top'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['lounge', 'umbrellas', 'market'], default: 'lounge' },
    { key: 'table', kind: 'choice', options: ['oak', 'felt', 'velvet'], default: 'oak' },
    { key: 'face', kind: 'choice', options: ['classic', 'big', 'night'], default: 'classic' },
    { key: 'back', kind: 'choice', options: ['wave', 'royal', 'star'], default: 'wave' },
    { key: 'autoSort', kind: 'toggle', default: true },
    { key: 'helper', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/rummy51.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_shuffle.m4a') as number,
      draw: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      take: require('../../../../../assets/games/audio/fx_swap.m4a') as number,
      open: require('../../../../../assets/games/audio/fx_reveal.m4a') as number,
      meld: require('../../../../../assets/games/audio/fx_trick.m4a') as number,
      swap: require('../../../../../assets/games/audio/fx_crown.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
