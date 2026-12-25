import type { RefereeGame } from '../referee/types.ts';

import { backgammonEngine } from './backgammon/engine/engine.ts';
import { batakEngine } from './batak/engine/engine.ts';
import { okeyEngine } from './okey/engine/engine.ts';
import { battleshipEngine } from './battleship/engine/engine.ts';
import { bluffEngine } from './bluff/engine/engine.ts';
import { bowlingEngine } from './bowling/engine/engine.ts';
import { categoriesEngine } from './categories/engine/engine.ts';
import { checkersEngine } from './checkers/engine/engine.ts';
import { chessEngine } from './chess/engine/engine.ts';
import { colorstormEngine } from './colorstorm/engine/engine.ts';
import { dominoEngine } from './domino/engine/engine.ts';
import { estateEngine } from './estate/engine/engine.ts';
import { forbiddenEngine } from './forbidden/engine/engine.ts';
import { fourupEngine } from './fourup/engine/engine.ts';
import { golfEngine } from './golf/engine/engine.ts';
import { hoopsEngine } from './hoops/engine/engine.ts';
import { kingEngine } from './king/engine/engine.ts';
import { ludoEngine } from './ludo/engine/engine.ts';
import { mangalaEngine } from './mangala/engine/engine.ts';
import { memoryEngine } from './memory/engine/engine.ts';
import { pistiEngine } from './pisti/engine/engine.ts';
import { poolEngine } from './pool/engine/engine.ts';
import { rummy51Engine } from './rummy51/engine/engine.ts';
import { sketchEngine } from './sketch/engine/engine.ts';
import { triviaEngine } from './trivia/engine/engine.ts';
import { vampireEngine } from './vampire/engine/engine.ts';
import { wordChainEngine } from './word_chain/engine/engine.ts';

/** The engines the table server on Cloudflare runs (docs/TABLE-SERVER.md); their ids are also in `table/wire.ts` and in `table_games` of the database. */
const TABLES: Readonly<Record<string, RefereeGame>> = Object.fromEntries(
  ([
    pistiEngine, batakEngine, okeyEngine, kingEngine, rummy51Engine, bluffEngine, colorstormEngine,
    chessEngine, backgammonEngine, checkersEngine, fourupEngine, mangalaEngine, dominoEngine, ludoEngine, battleshipEngine, estateEngine,
    categoriesEngine, forbiddenEngine, sketchEngine, vampireEngine,
    poolEngine, golfEngine, hoopsEngine, bowlingEngine,
    triviaEngine, wordChainEngine, memoryEngine,
  ] as unknown as RefereeGame[]).map((g) => [g.id, g]),
);
export const TABLE_ENGINES = Object.keys(TABLES);
export const tableEngine = (id: string): RefereeGame | null => (Object.hasOwn(TABLES, id) ? TABLES[id]! : null);

/** How many ordinary tables one match counts for in an object: bowling rolls every ball again pin by pin (measured: up to 40 ms a ball, six lanes at once). */
export const tableWeight = (id: string): number => (id === 'bowling' ? 8 : 1);
