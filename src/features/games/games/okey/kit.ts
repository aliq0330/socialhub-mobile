import type { KitSpec } from '../../kit/useMatchKit';

export type OkeySound = 'tap' | 'draw' | 'drop' | 'lay' | 'shuffle' | 'turn' | 'good' | 'bad' | 'win' | 'lose' | 'tick';

export const okeyKit: KitSpec<OkeySound> = {
  id: 'okey',
  is3d: false,
  without: ['speed', 'hints', 'confirm', 'bigText', 'zoom'],
  deep: { key: 'tableView', value: 'deep' },
  options: [
    { key: 'tableView', kind: 'choice', options: ['flat', 'deep'], default: 'flat' },
    { key: 'countdown', kind: 'toggle', default: true },
    { key: 'flair', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/okey.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      draw: require('../../../../../assets/games/audio/fx_draw.m4a') as number,
      drop: require('../../../../../assets/games/audio/fx_domino.m4a') as number,
      lay: require('../../../../../assets/games/audio/fx_clack.m4a') as number,
      shuffle: require('../../../../../assets/games/audio/fx_spill.m4a') as number,
      turn: require('../../../../../assets/games/audio/fx_turn.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
    },
  },
};
