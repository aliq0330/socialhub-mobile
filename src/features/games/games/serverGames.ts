import type { RefereeGame } from '../referee/types.ts';

import { memoryEngine } from './memory/engine/engine.ts';
import { REFEREE_GAMES } from './referees.ts';
import { triviaEngine } from './trivia/engine/engine.ts';
import { wordChainEngine } from './word_chain/engine/engine.ts';

/**
 * Every game a server judges: the ones the phone can also play against the computer (`referees.ts`) and the ones whose content stays on the server
 * (`onlineOnly`). Only the server bundles, the tools and the tests may import this file: with it the answers of Bil Bakalım would be in the app.
 */
export const SERVER_GAMES: readonly RefereeGame[] = [...REFEREE_GAMES, triviaEngine, wordChainEngine, memoryEngine] as readonly RefereeGame[];

const BY_ID = new Map(SERVER_GAMES.map((g) => [g.id, g]));

export const serverGame = (id: string): RefereeGame | null => BY_ID.get(id) ?? null;
