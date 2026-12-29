import type { GameClient } from '../types';

import { BalloonsResults, BalloonsView } from './BalloonsView';
import { balloonsLobby } from './lobby/hall';

export const balloonsClient = { id: 'balloons', room: { View: BalloonsView, fullScreen: true, finaleMs: 9000, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: BalloonsResults, Hall: balloonsLobby } } satisfies GameClient;
