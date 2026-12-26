import type { GameDefinition } from '../engine/definition.ts';

import { battleshipDefinition } from './battleship/definition.ts';
import { categoriesDefinition } from './categories/definition.ts';
import { chessDefinition } from './chess/definition.ts';
import { backgammonDefinition } from './backgammon/definition.ts';
import { pistiDefinition } from './pisti/definition.ts';
import { batakDefinition } from './batak/definition.ts';
import { nightfallDefinition } from './nightfall/definition.ts';
import { okeyDefinition } from './okey/definition.ts';
import { vampireDefinition } from './vampire/definition.ts';
import { golfDefinition } from './golf/definition.ts';
import { headballDefinition } from './headball/definition.ts';
import { bowlingDefinition } from './bowling/definition.ts';
import { colorstormDefinition } from './colorstorm/definition.ts';
import { forbiddenDefinition } from './forbidden/definition.ts';
import { korebeDefinition } from './korebe/definition.ts';
import { copsrobbersDefinition } from './copsrobbers/definition.ts';
import { giantballDefinition } from './giantball/definition.ts';
import { hideseekDefinition } from './hideseek/definition.ts';
import { starshipDefinition } from './starship/definition.ts';
import { dodgeballDefinition } from './dodgeball/definition.ts';
import { dragonDefinition } from './dragon/definition.ts';
import { estateDefinition } from './estate/definition.ts';
import { kingDefinition } from './king/definition.ts';
import { rummy51Definition } from './rummy51/definition.ts';
import { bluffDefinition } from './bluff/definition.ts';
import { checkersDefinition } from './checkers/definition.ts';
import { fourupDefinition } from './fourup/definition.ts';
import { mangalaDefinition } from './mangala/definition.ts';
import { dominoDefinition } from './domino/definition.ts';
import { hockeyDefinition } from './hockey/definition.ts';
import { hoopsDefinition } from './hoops/definition.ts';
import { poolDefinition } from './pool/definition.ts';
import { sketchDefinition } from './sketch/definition.ts';
import { ludoDefinition } from './ludo/definition.ts';
import { memoryDefinition } from './memory/definition.ts';
import { racingDefinition } from './racing/definition.ts';
import { subwayDefinition } from './subway/definition.ts';
import { triviaDefinition } from './trivia/definition.ts';
import { wordChainDefinition } from './word_chain/definition.ts';

/**
 * The games this app version knows, in the order the app lists them. This is the ONE list of games on the pure side: the platform's
 * tables (`engine/catalog.ts`: manifests, settings) are derived from it and never name a game. A game that is not here does not exist
 * for the client. Pure TypeScript, loadable by `node --test`. The UI side has its own single list, `games/clients.ts`.
 */
export const GAME_DEFINITIONS: readonly GameDefinition[] = [
  triviaDefinition,
  okeyDefinition,
  wordChainDefinition,
  memoryDefinition,
  subwayDefinition,
  racingDefinition,
  battleshipDefinition,
  ludoDefinition,
  categoriesDefinition,
  chessDefinition,
  backgammonDefinition,
  pistiDefinition,
  batakDefinition,
  vampireDefinition,
  sketchDefinition,
  poolDefinition,
  golfDefinition,
  hoopsDefinition,
  hockeyDefinition,
  headballDefinition,
  korebeDefinition,
  bowlingDefinition,
  colorstormDefinition,
  forbiddenDefinition,
  starshipDefinition,
  giantballDefinition,
  hideseekDefinition,
  estateDefinition,
  checkersDefinition,
  fourupDefinition,
  mangalaDefinition,
  dominoDefinition,
  kingDefinition,
  rummy51Definition,
  bluffDefinition,
  dragonDefinition,
  dodgeballDefinition,
  nightfallDefinition,
  copsrobbersDefinition,
];
