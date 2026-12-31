import { useMemo } from 'react';

import { useGameAudio } from '../../../kit/useGameAudio';
import type { EnvironmentKind } from '../engine/tracks';

/** Two pieces of our own (`tools/games/music.py`): one for the open road, one for the city at night. */
const DAY = { music: require('../../../../../../assets/games/audio/race_day.m4a') as number, effects: {} };
const NIGHT = { music: require('../../../../../../assets/games/audio/race_night.m4a') as number, effects: {} };
/** Under the engine, which tells the driver more; the first volume (0.6) is as loud as the music was before it could be set. */
const LEVEL = 0.7;

export function useRacingMusic(volume: number, world: EnvironmentKind, playing: boolean): void {
  const options = useMemo(() => ({ music: volume * LEVEL, effects: 0 }), [volume]);
  useGameAudio<never>(world === 'city' || world === 'neo' ? NIGHT : DAY, options, playing);
}
