import type { GameClient } from '../types';

import { BalloonsResults, BalloonsView } from './BalloonsView';
import { balloonsLobby } from './lobby/hall';
import { balloonsScore } from './score';

export const balloonsClient = { id: 'balloons', room: { scores: balloonsScore, View: BalloonsView, fullScreen: true, finaleMs: 9000, practice: { least: 7, opponents: 7, without: ['sides', 'bots'] }, Results: BalloonsResults, Hall: balloonsLobby } } satisfies GameClient;
