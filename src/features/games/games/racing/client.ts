import type { GameClient } from '../types';

import { RacingLobby, RacingPlayerCar } from './RacingLobby';
import { RacingRaceView } from './RacingRaceView';
import { RacingResults } from './RacingResults';
import { RacingLeaderboardScreen } from './screens/RacingLeaderboardScreen';
import { RacingScreen } from './screens/RacingScreen';

export const racingClient = {
  id: 'racing',
  room: { View: RacingRaceView, fullScreen: true, Results: RacingResults, Lobby: RacingLobby, PlayerTag: RacingPlayerCar },
  // `play` is the solo practice (/games/solo/racing); the multiplayer race is the room view above.
  screens: { play: RacingScreen, leaderboard: RacingLeaderboardScreen },
} satisfies GameClient;
