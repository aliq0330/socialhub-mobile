import type { KitSpec } from '../../kit/useMatchKit';

export type MemorySound = 'flip' | 'close' | 'pair' | 'turn' | 'good' | 'bad' | 'win' | 'lose' | 'tick';

export const memoryKit: KitSpec<MemorySound> = {
  id: 'memory',
  is3d: false,
  without: ['hints', 'confirm'],
  options: [
    { key: 'countdown', kind: 'toggle', default: true },
    { key: 'numbers', kind: 'toggle', default: false },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/memory.m4a') as number,
    effects: {
      flip: require('../../../../../assets/games/audio/fx_place.m4a') as number,
      close: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      pair: require('../../../../../assets/games/audio/fx_glasschime.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
    },
  },
};
