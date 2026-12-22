import type { KitSpec } from '../../kit/useMatchKit';

/* eslint-disable @typescript-eslint/no-require-imports */
export type ChessSound = 'tap' | 'turn' | 'place' | 'slide' | 'capture' | 'check' | 'tick' | 'good' | 'bad' | 'win' | 'lose';

export const chessKit: KitSpec<ChessSound> = {
  id: 'chess',
  is3d: true,
  options: [
    { key: 'view', kind: 'choice', options: ['seat', 'top', 'flat'], default: 'seat' },
    { key: 'board', kind: 'choice', options: ['marble', 'wood', 'green'], default: 'marble' },
    { key: 'pieces', kind: 'choice', options: ['classic', 'ivory', 'metal'], default: 'classic' },
    { key: 'table', kind: 'choice', options: ['walnut', 'velvet', 'oak'], default: 'walnut' },
    { key: 'lastMove', kind: 'toggle', default: true },
    { key: 'coords', kind: 'toggle', default: true },
    { key: 'moves', kind: 'toggle', default: true },
    { key: 'autoQueen', kind: 'toggle', default: false },
    { key: 'lowTime', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/chess.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      place: require('../../../../../assets/games/audio/fx_place.m4a') as number,
      slide: require('../../../../../assets/games/audio/fx_slide.m4a') as number,
      capture: require('../../../../../assets/games/audio/fx_checker.m4a') as number,
      check: require('../../../../../assets/games/audio/fx_check.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
    },
  },
};
