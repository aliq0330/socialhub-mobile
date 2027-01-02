import type { GameClient } from '../types';

import { CopsrobbersResults, CopsrobbersView } from './CopsrobbersView';
import { copsrobbersLobby } from './lobby/hall';
import { copsrobbersScore } from './score';
import { SIDES } from './skins';

export const copsrobbersClient = { id: 'copsrobbers', room: { sides: { names: ['games.room.side0', 'games.room.side1'], colors: SIDES }, scores: copsrobbersScore, View: CopsrobbersView, fullScreen: true, finaleMs: 9000, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: CopsrobbersResults, Hall: copsrobbersLobby } } satisfies GameClient;
