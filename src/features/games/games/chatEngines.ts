import type { RefereeGame } from '../referee/types.ts';

import { categoriesInChat } from './categories/engine/chat.ts';
import { serverGame } from './serverGames.ts';
import { sketchInChat } from './sketch/engine/chat.ts';

/** Games whose rules are other ones in a chat (docs/CHAT-GAMES.md). Server only: the app must not import this file. */
const OWN: Readonly<Record<string, RefereeGame>> = { categories: categoriesInChat as RefereeGame, sketch: sketchInChat as RefereeGame };

/** The rules of a game as it is played in a chat. */
export const chatEngine = (id: string): RefereeGame | null => OWN[id] ?? serverGame(id);
