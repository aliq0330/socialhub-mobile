import type { KitSpec } from '../../kit/useMatchKit';

export type TriviaSound = 'pick' | 'next' | 'right' | 'wrong' | 'turn' | 'good' | 'bad' | 'win' | 'lose' | 'tick';

export const triviaKit: KitSpec<TriviaSound> = {
  id: 'trivia',
  is3d: false,
  decor: ['bulbs'],
  without: ['speed', 'hints', 'confirm'],
  options: [
    { key: 'countdown', kind: 'toggle', default: true },
    { key: 'bulbs', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/trivia.m4a') as number,
    effects: {
      pick: require('../../../../../assets/games/audio/fx_click.m4a') as number,
      next: require('../../../../../assets/games/audio/fx_reveal.m4a') as number,
      right: require('../../../../../assets/games/audio/fx_cheer.m4a') as number,
      wrong: require('../../../../../assets/games/audio/fx_buzz.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
    },
  },
};
