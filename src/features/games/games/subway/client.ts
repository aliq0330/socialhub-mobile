import { withGameLook } from '@/core/theme';

import type { GameClient } from '../types';

import { subwayLook } from './look';
import { SubwayGameScreen } from './screens/SubwayGameScreen';
import { SubwayLeaderboardScreen } from './screens/SubwayLeaderboardScreen';
import { SubwayRaceView } from './SubwayRaceView';
import { SubwayResults } from './SubwayResults';

export const subwayClient = {
  id: 'subway',
  room: { feed: { tall: { left: 48, top: 176 } }, View: SubwayRaceView, fullScreen: true, Results: SubwayResults },
  // `play` is the solo time trial (/games/solo/subway); the multiplayer race is the room view above.
  screens: { play: withGameLook(subwayLook, SubwayGameScreen), leaderboard: withGameLook(subwayLook, SubwayLeaderboardScreen) },
} satisfies GameClient;
