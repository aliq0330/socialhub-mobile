import { useMemo } from 'react';

import { useGameAudio } from '../../../kit/useGameAudio';
import type { EnvironmentKind } from '../engine/tracks';

/** Two pieces of our own (`tools/games/music.py`): one for the open road, one for the city at night. */
const DAY = { music: require('../../../../../../assets/games/audio/race_day.m4a') as number, effects: {} };
const NIGHT = { music: require('../../../../../../assets/games/audio/race_night.m4a') as number, effects: {} };
/** Under the engine, which tells the driver more. */
const LEVEL = 0.42;

export function useRacingMusic(on: boolean, world: EnvironmentKind, playing: boolean): void {
  const options = useMemo(() => ({ music: on ? LEVEL : 0, effects: 0 }), [on]);
  useGameAudio<never>(world === 'city' || world === 'neo' ? NIGHT : DAY, options, playing);
}
