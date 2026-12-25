import { withGameLook } from '@/core/theme';

import { battleshipClient } from './battleship/client';
import { categoriesClient } from './categories/client';
import { chessClient } from './chess/client';
import { backgammonClient } from './backgammon/client';
import { pistiClient } from './pisti/client';
import { batakClient } from './batak/client';
import { okeyClient } from './okey/client';
import { vampireClient } from './vampire/client';
import { golfClient } from './golf/client';
import { headballClient } from './headball/client';
import { bowlingClient } from './bowling/client';
import { colorstormClient } from './colorstorm/client';
import { forbiddenClient } from './forbidden/client';
import { korebeClient } from './korebe/client';
import { giantballClient } from './giantball/client';
import { hideseekClient } from './hideseek/client';
import { starshipClient } from './starship/client';
import { dodgeballClient } from './dodgeball/client';
import { dragonClient } from './dragon/client';
import { estateClient } from './estate/client';
import { kingClient } from './king/client';
import { rummy51Client } from './rummy51/client';
import { bluffClient } from './bluff/client';
import { checkersClient } from './checkers/client';
import { fourupClient } from './fourup/client';
import { mangalaClient } from './mangala/client';
import { dominoClient } from './domino/client';
import { hockeyClient } from './hockey/client';
import { hoopsClient } from './hoops/client';
import { poolClient } from './pool/client';
import { sketchClient } from './sketch/client';
import { ludoClient } from './ludo/client';
import { memoryClient } from './memory/client';
import { nightfallLook } from './nightfall/look';
import { NightfallScreen as NightfallScreenBase } from './nightfall/screens/NightfallScreen';
import { racingClient } from './racing/client';
import { subwayClient } from './subway/client';
import { triviaClient } from './trivia/client';
import type { GameClient } from './types';
import { wordChainClient } from './word_chain/client';

/**
 * The games' UI side: the ONE list of what each game draws. The registry (`games/registry.ts`) pairs it with the definitions
 * (`games/definitions.ts`) by id, and the module's public entry (`../index.ts`) gates and exports the screens a game declares.
 * Nothing else in the platform imports a game's folder.
 */
export const GAME_CLIENTS: readonly GameClient[] = [triviaClient, wordChainClient, memoryClient, subwayClient, racingClient, battleshipClient, ludoClient, categoriesClient,
  chessClient, backgammonClient, pistiClient, batakClient, okeyClient, vampireClient, sketchClient, poolClient, golfClient, hoopsClient, hockeyClient, headballClient, korebeClient, bowlingClient, colorstormClient, forbiddenClient, starshipClient, hideseekClient, estateClient, kingClient, rummy51Client, bluffClient, checkersClient, fourupClient, mangalaClient,dominoClient, giantballClient, dragonClient, dodgeballClient];

/** The typed clients of the two games that bring their own routes (their `screens` keep their real prop types). */
export { racingClient, subwayClient };

/**
 * NIGHTFALL is not a platform room game: it plays on its own real-time game server (docs/NIGHTFALL-SERVER.md) and brings its own
 * route (/games/solo/nightfall), so it has no definition or room view; only its screen is listed here for the module entry.
 */
export const NightfallScreen = withGameLook(nightfallLook, NightfallScreenBase);

/** ENKAZ is a web page of its own (docs/ENKAZ.md): this screen shows it. */
export { EnkazScreen } from './enkaz/EnkazScreen';

/** What the platform's home and "play on your phone" pages say about the games that run on the phone. */
export { DEFAULT_TEAM_SIZE } from './nightfall/engine/protocol';
export { TRACKS as RACING_TRACKS } from './racing/engine/tracks';
export { useSubwayBest } from './subway/store';
