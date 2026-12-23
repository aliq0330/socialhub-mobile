import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type CheckersSound = 'tap' | 'turn' | 'place' | 'slide' | 'capture' | 'crown' | 'good' | 'bad' | 'win' | 'lose';

export const checkersKit: KitSpec<CheckersSound> = {
  id: 'checkers',
  is3d: true,
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'low', 'top'], default: 'seat' },
    { key: 'room', kind: 'choice', options: ['tavern', 'garden', 'ballroom'], default: 'tavern' },
    { key: 'board', kind: 'choice', options: ['walnut', 'maple', 'marble'], default: 'walnut' },
    { key: 'pieces', kind: 'choice', options: ['wood', 'ivory', 'marble'], default: 'wood' },
    { key: 'table', kind: 'choice', options: ['walnut', 'oak', 'velvet'], default: 'walnut' },
    { key: 'lastMove', kind: 'toggle', default: true },
    { key: 'must', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/checkers.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      place: require('../../../../../assets/games/audio/fx_checker.m4a') as number,
      slide: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      capture: require('../../../../../assets/games/audio/fx_capture.m4a') as number,
      crown: require('../../../../../assets/games/audio/fx_crown.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
