import type { KitSpec } from '../../kit/useMatchKit';

export type StarshipSound = 'tap' | 'tick' | 'good' | 'bad' | 'win' | 'lose' | 'footstep' | 'freeze' | 'klaxon' | 'vent' | 'jobdone' | 'meeting' | 'launch' | 'vote' | 'door' | 'blackout' | 'reveal' | 'steam';

export const starshipKit: KitSpec<StarshipSound> = {
  id: 'starship',
  is3d: true,
  without: ['speed', 'confirm'],
  options: [
    { key: 'hold', kind: 'choice', options: ['wide', 'upright'], default: 'wide' },
    { key: 'side', kind: 'choice', options: ['any', 'crew', 'traitor'], default: 'any' },
    { key: 'camera', kind: 'choice', options: ['near', 'normal', 'far'], default: 'normal' },
    { key: 'guide', kind: 'toggle', default: true },
    { key: 'names', kind: 'toggle', default: true },
    { key: 'stick', kind: 'choice', options: ['free', 'fixed'], default: 'free' },
    { key: 'buttons', kind: 'choice', options: ['normal', 'large'], default: 'normal' },
    { key: 'swap', kind: 'toggle', default: false },
    { key: 'shake', kind: 'toggle', default: true },
  ],
  sounds: {
    music: require('../../../../../assets/games/audio/starship.m4a') as number,
    effects: {
      tap: require('../../../../../assets/games/audio/fx_tap.m4a') as number,
      tick: require('../../../../../assets/games/audio/fx_tick.m4a') as number,
      good: require('../../../../../assets/games/audio/fx_good.m4a') as number,
      bad: require('../../../../../assets/games/audio/fx_bad.m4a') as number,
      win: require('../../../../../assets/games/audio/fx_win.m4a') as number,
      lose: require('../../../../../assets/games/audio/fx_lose.m4a') as number,
      footstep: require('../../../../../assets/games/audio/fx_footstep.m4a') as number,
      freeze: require('../../../../../assets/games/audio/fx_freeze.m4a') as number,
      klaxon: require('../../../../../assets/games/audio/fx_klaxon.m4a') as number,
      vent: require('../../../../../assets/games/audio/fx_vent.m4a') as number,
      jobdone: require('../../../../../assets/games/audio/fx_jobdone.m4a') as number,
      meeting: require('../../../../../assets/games/audio/fx_meeting.m4a') as number,
      launch: require('../../../../../assets/games/audio/fx_launch.m4a') as number,
      vote: require('../../../../../assets/games/audio/fx_vote.m4a') as number,
      door: require('../../../../../assets/games/audio/fx_door.m4a') as number,
      blackout: require('../../../../../assets/games/audio/fx_blackout.m4a') as number,
      reveal: require('../../../../../assets/games/audio/fx_reveal.m4a') as number,
      steam: require('../../../../../assets/games/audio/fx_steam.m4a') as number,
    },
  },
};
