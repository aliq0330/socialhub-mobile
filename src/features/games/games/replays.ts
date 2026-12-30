import type { RefereeGame } from '../referee/types.ts';

import { memoryEngine } from './memory/engine/engine.ts';
import { refereeGame } from './referees.ts';

/** The rules a finished round is shown with once more on the phone (docs/CHAT-GAMES.md). Hafıza has nothing in them that a phone must not know: the cards come from the seed. */
export const replayGame = (id: string): RefereeGame | null => (id === memoryEngine.id ? (memoryEngine as RefereeGame) : refereeGame(id));
