import type { GameClient } from '../types';

import { CopsrobbersResults, CopsrobbersView } from './CopsrobbersView';
import { copsrobbersLobby } from './lobby/hall';

export const copsrobbersClient = { id: 'copsrobbers', room: { View: CopsrobbersView, fullScreen: true, finaleMs: 9000, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: CopsrobbersResults, Hall: copsrobbersLobby } } satisfies GameClient;
