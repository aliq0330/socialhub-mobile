import type { KitSpec } from '../../kit/useMatchKit';

export type WordChainSound = 'chalk' | 'heart' | 'turn' | 'good' | 'bad' | 'win' | 'lose' | 'tick';

export const wordChainKit: KitSpec<WordChainSound> = {
  id: 'word_chain',
  is3d: false,
  without: ['speed', 'hints', 'confirm'],
  options: [
    { key: 'countdown', kind: 'toggle', default: true },
    { key: 'history', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/word_chain.m4a') as number,
    effects: {
      chalk: require('../../../../../assets/games/audio/fx_chalk.m4a') as number,
      heart: require('../../../../../assets/games/audio/fx_heart.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
    },
  },
};
