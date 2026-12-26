import type { RefereeGame } from '../referee/types.ts';

import { battleshipEngine } from './battleship/engine/engine.ts';
import { categoriesEngine } from './categories/engine/engine.ts';
import { chessEngine } from './chess/engine/engine.ts';
import { backgammonEngine } from './backgammon/engine/engine.ts';
import { pistiEngine } from './pisti/engine/engine.ts';
import { batakEngine } from './batak/engine/engine.ts';
import { okeyEngine } from './okey/engine/engine.ts';
import { vampireEngine } from './vampire/engine/engine.ts';
import { golfEngine } from './golf/engine/engine.ts';
import { headballEngine } from './headball/engine/engine.ts';
import { bowlingEngine } from './bowling/engine/engine.ts';
import { colorstormEngine } from './colorstorm/engine/engine.ts';
import { forbiddenEngine } from './forbidden/engine/engine.ts';
import { korebeEngine } from './korebe/engine/engine.ts';
import { copsrobbersEngine } from './copsrobbers/engine/engine.ts';
import { giantballEngine } from './giantball/engine/engine.ts';
import { hideseekEngine } from './hideseek/engine/engine.ts';
import { starshipEngine } from './starship/engine/engine.ts';
import { dodgeballEngine } from './dodgeball/engine/engine.ts';
import { nightfallEngine } from './nightfall/engine/engine.ts';
import { dragonEngine } from './dragon/engine/engine.ts';
import { estateEngine } from './estate/engine/engine.ts';
import { kingEngine } from './king/engine/engine.ts';
import { rummy51Engine } from './rummy51/engine/engine.ts';
import { bluffEngine } from './bluff/engine/engine.ts';
import { checkersEngine } from './checkers/engine/engine.ts';
import { fourupEngine } from './fourup/engine/engine.ts';
import { mangalaEngine } from './mangala/engine/engine.ts';
import { dominoEngine } from './domino/engine/engine.ts';
import { hockeyEngine } from './hockey/engine/engine.ts';
import { hoopsEngine } from './hoops/engine/engine.ts';
import { poolEngine } from './pool/engine/engine.ts';
import { sketchEngine } from './sketch/engine/engine.ts';
import { ludoEngine } from './ludo/engine/engine.ts';

/** The ONE list of games judged by the referee (docs/GAME-REFEREE.md). Pure: the Edge Function bundle, the local matches and the tests load it. */
export const REFEREE_GAMES: readonly RefereeGame[] = [battleshipEngine, ludoEngine, categoriesEngine, chessEngine, backgammonEngine, pistiEngine, batakEngine, okeyEngine, vampireEngine, sketchEngine, poolEngine, golfEngine, hoopsEngine, hockeyEngine, headballEngine, korebeEngine, bowlingEngine, colorstormEngine, forbiddenEngine, starshipEngine, hideseekEngine, estateEngine, kingEngine, rummy51Engine, bluffEngine, checkersEngine, fourupEngine, mangalaEngine, dominoEngine, copsrobbersEngine, giantballEngine, dragonEngine, dodgeballEngine, nightfallEngine];

const BY_ID = new Map(REFEREE_GAMES.map((g) => [g.id, g]));

export const refereeGame = (id: string): RefereeGame | null => BY_ID.get(id) ?? null;
