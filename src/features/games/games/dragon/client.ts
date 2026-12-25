import type { GameClient } from '../types';

import { DragonResults, DragonView } from './DragonView';
import { dragonLobby } from './lobby/hall';

export const dragonClient = { id: 'dragon', room: { View: DragonView, fullScreen: true, finaleMs: 8000, practice: { least: 3, opponents: 7, without: ['company', 'bots'] }, Results: DragonResults, Hall: dragonLobby } } satisfies GameClient;
