import type { KitSpec } from '../../kit/useMatchKit';

 
export type FourupSound = 'tap' | 'turn' | 'drop' | 'spill' | 'line' | 'good' | 'bad' | 'win' | 'lose';

export const fourupKit: KitSpec<FourupSound> = {
  id: 'fourup',
  is3d: true,
  zoom: true,
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'side', 'high'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['harbour', 'umbrellas', 'arena'], default: 'harbour' },
    { key: 'frame', kind: 'choice', options: ['blue', 'white', 'wood'], default: 'blue' },
    { key: 'discs', kind: 'choice', options: ['classic', 'sea', 'night'], default: 'classic' },
    { key: 'table', kind: 'choice', options: ['oak', 'walnut', 'marble'], default: 'oak' },
    { key: 'lastDisc', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/fourup.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      drop: require('../../../../../assets/games/audio/fx_disc.m4a') as number,
      spill: require('../../../../../assets/games/audio/fx_spill.m4a') as number,
      line: require('../../../../../assets/games/audio/fx_line.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
