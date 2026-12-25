import type { KitSpec } from '../../kit/useMatchKit';

export type EstateSound = 'tap' | 'turn' | 'step' | 'dice' | 'build' | 'landmark' | 'cash' | 'rent' | 'take' | 'card' | 'thunder' | 'plane' | 'party' | 'region' | 'broke' | 'last' | 'good' | 'bad' | 'win' | 'lose';

export const estateKit: KitSpec<EstateSound> = {
  id: 'estate',
  is3d: true,
  // Nothing is done by one touch anyway: a field is chosen first, the button does it.
  without: ['confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'upright' },
    { key: 'view', kind: 'choice', options: ['follow', 'whole', 'top'], default: 'follow' },
    { key: 'board', kind: 'choice', options: ['cream', 'night', 'mint'], default: 'cream' },
    { key: 'sea', kind: 'choice', options: ['turquoise', 'deep'], default: 'turquoise' },
    { key: 'pawn', kind: 'choice', options: ['car', 'ferry', 'simit'], default: 'car' },
    { key: 'table', kind: 'choice', options: ['walnut', 'velvet', 'oak'], default: 'walnut' },
    { key: 'autoRoll', kind: 'toggle', default: false },
    { key: 'rents', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/estate.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      step: require('../../../../../assets/games/audio/fx_place.m4a') as number,
      dice: require('../../../../../assets/games/audio/fx_dice.m4a') as number,
      build: require('../../../../../assets/games/audio/fx_build.m4a') as number,
      landmark: require('../../../../../assets/games/audio/fx_landmark.m4a') as number,
      cash: require('../../../../../assets/games/audio/fx_cash.m4a') as number,
      rent: require('../../../../../assets/games/audio/fx_coins.m4a') as number,
      take: require('../../../../../assets/games/audio/fx_seized.m4a') as number,
      card: require('../../../../../assets/games/audio/fx_card.m4a') as number,
      thunder: require('../../../../../assets/games/audio/fx_thunder.m4a') as number,
      plane: require('../../../../../assets/games/audio/fx_plane.m4a') as number,
      party: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      region: require('../../../../../assets/games/audio/fx_reveal.m4a') as number,
      broke: require('../../../../../assets/games/audio/fx_last.m4a') as number,
      last: require('../../../../../assets/games/audio/fx_gong.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
