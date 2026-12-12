import { GAME_MANIFESTS } from '../engine/catalog';
import { createGameRegistry } from '../engine/registry';

import { MemoryView } from './memory/MemoryView';
import { RacingLobby, RacingPlayerCar } from './racing/RacingLobby';
import { RacingRaceView } from './racing/RacingRaceView';
import { RacingResults } from './racing/RacingResults';
import { SubwayRaceView } from './subway/SubwayRaceView';
import { SubwayResults } from './subway/SubwayResults';
import { TriviaView } from './trivia/TriviaView';
import type { GameClientModule } from './types';
import { WordChainView } from './word_chain/WordChainView';

const VIEWS: Record<string, GameClientModule> = {
  trivia: { View: TriviaView },
  word_chain: { View: WordChainView },
  memory: { View: MemoryView },
  subway: { View: SubwayRaceView, fullScreen: true, Results: SubwayResults },
  racing: { View: RacingRaceView, fullScreen: true, Results: RacingResults, Lobby: RacingLobby, PlayerTag: RacingPlayerCar },
};

/** The games this app version can show. Adding a game = its manifest in GAME_MANIFESTS + one view here (plus its server handler). */
export const gameRegistry = createGameRegistry<GameClientModule>();
for (const manifest of GAME_MANIFESTS) {
  const module = VIEWS[manifest.id];
  if (module) gameRegistry.register(manifest, module);
}
